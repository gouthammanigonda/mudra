import express, { type Request as ExpressRequest } from 'express';
import { randomUUID } from 'node:crypto';
import { resolveIdentityPeer, type IdentityPeerMode } from '../identity/http-router.js';

const updatePath = '/api/v1/admin/config/limits';
const historyPath = '/api/v1/admin/config/history';
const maxBytes = 4096;
const bodyBudgetMs = 3000;
const singleHeaders = new Set([
  'host',
  'cookie',
  'origin',
  'authorization',
  'content-type',
  'content-length',
  'content-encoding',
  'transfer-encoding',
  'x-mudra-csrf',
]);
const forwardedHeaders = [
  'cookie',
  'origin',
  'content-type',
  'content-length',
  'content-encoding',
  'transfer-encoding',
  'x-mudra-csrf',
] as const;

type BodyResult =
  | { kind: 'valid'; bytes: Uint8Array<ArrayBuffer> }
  | { kind: 'oversized' | 'invalid' };

// Bound the actual incoming stream, not only its declared Content-Length.
function readBody(req: ExpressRequest): Promise<BodyResult> {
  return new Promise((resolve) => {
    const bytes = new Uint8Array(maxBytes);
    let used = 0;
    let settled = false;
    const timer = setTimeout(() => finish({ kind: 'invalid' }), bodyBudgetMs);

    function finish(result: BodyResult) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req.pause();
      req.off('data', onData);
      req.off('end', onEnd);
      resolve(result);
    }

    function onData(chunk: Buffer) {
      if (used + chunk.byteLength > maxBytes) {
        finish({ kind: 'oversized' });
        return;
      }
      bytes.set(chunk, used);
      used += chunk.byteLength;
    }

    function onEnd() {
      const length = req.headers['content-length'];
      if (length !== undefined && Number(length) !== used) {
        finish({ kind: 'invalid' });
        return;
      }
      finish({ kind: 'valid', bytes: bytes.slice(0, used) });
    }

    req.once('aborted', () => finish({ kind: 'invalid' }));
    req.once('error', () => finish({ kind: 'invalid' }));
    if (req.aborted || req.destroyed) {
      finish({ kind: 'invalid' });
      return;
    }
    if (req.readableEnded) {
      onEnd();
      return;
    }
    req.on('end', onEnd);
    req.on('data', onData);
  });
}

// Only for explicit controlled composition. No production route mount is added here.
export function createRuntimeConfigAdminRouter(
  origin: string,
  handle: (request: Request, ip: string) => Promise<Response>,
  peerMode: IdentityPeerMode = 'direct',
) {
  const router = express.Router({ caseSensitive: true, strict: true });
  router.use(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const requestId = String(res.getHeader('X-Request-Id') ?? randomUUID());
    res.setHeader('X-Request-Id', requestId);
    function reject(status: number, code: string) {
      // An incomplete body must not be reused as part of a later keep-alive request.
      if (!req.readableEnded) res.setHeader('Connection', 'close');
      res
        .status(status)
        .type('application/json')
        .end(
          JSON.stringify({
            error: { code, message: 'Configuration request could not be completed', requestId },
          }),
        );
    }

    const target = req.originalUrl;
    const rawPath = target.split('?')[0];
    if (rawPath !== updatePath && rawPath !== historyPath) {
      reject(404, 'RESOURCE_UNAVAILABLE');
      return;
    }
    const isUpdate = rawPath === updatePath;
    const allowed = isUpdate ? 'PATCH' : 'GET';
    if (req.method !== allowed) {
      res.setHeader('Allow', allowed);
      reject(405, 'INVALID_METHOD');
      return;
    }
    const seen = new Set<string>();
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = (req.rawHeaders[i] ?? '').toLowerCase();
      if (!singleHeaders.has(name)) continue;
      if (seen.has(name)) {
        reject(400, 'INVALID_REQUEST');
        return;
      }
      seen.add(name);
    }
    const length = req.headers['content-length'];
    const transfer = req.headers['transfer-encoding'];
    if (
      target.includes('#') ||
      (isUpdate && target !== rawPath) ||
      req.headers.authorization !== undefined ||
      (length !== undefined && (!/^\d+$/.test(length) || transfer !== undefined)) ||
      (transfer !== undefined && transfer.toLowerCase() !== 'chunked') ||
      (!isUpdate && (transfer !== undefined || (length !== undefined && length !== '0')))
    ) {
      reject(400, 'INVALID_REQUEST');
      return;
    }
    const encoding = req.headers['content-encoding'];
    if (encoding !== undefined && encoding.toLowerCase() !== 'identity') {
      reject(415, 'UNSUPPORTED_MEDIA');
      return;
    }
    if ((isUpdate || req.headers.origin !== undefined) && req.headers.origin !== origin) {
      reject(403, 'INVALID_ORIGIN');
      return;
    }

    let peer: string;
    try {
      peer = resolveIdentityPeer(req.socket.remoteAddress ?? '', req.rawHeaders, peerMode);
    } catch {
      reject(403, 'INVALID_ORIGIN');
      return;
    }
    try {
      const headers = new Headers();
      for (const name of forwardedHeaders) {
        const value = req.headers[name];
        if (typeof value === 'string') headers.set(name, value);
      }
      let body: Uint8Array<ArrayBuffer> | undefined;
      if (isUpdate) {
        if (
          !/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(
            req.headers['content-type'] ?? '',
          )
        ) {
          reject(415, 'UNSUPPORTED_MEDIA');
          return;
        }
        if (length !== undefined && Number(length) > maxBytes) {
          reject(413, 'REQUEST_TOO_LARGE');
          return;
        }
        const result = await readBody(req);
        if (result.kind !== 'valid') {
          reject(
            result.kind === 'oversized' ? 413 : 400,
            result.kind === 'oversized' ? 'REQUEST_TOO_LARGE' : 'INVALID_REQUEST',
          );
          return;
        }
        body = result.bytes;
      }
      // Use the configured origin and exact target; never accept a client-supplied upstream host.
      const response = await handle(
        new Request(origin + target, {
          method: req.method,
          headers,
          ...(body === undefined ? {} : { body }),
        }),
        peer,
      );
      if (response.headers.has('set-cookie')) {
        reject(503, 'TEMPORARY_UNAVAILABLE');
        return;
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      for (const [name, value] of response.headers) res.setHeader(name, value);
      res.status(response.status).end(bytes);
    } catch {
      reject(503, 'TEMPORARY_UNAVAILABLE');
    }
  });
  return router;
}
