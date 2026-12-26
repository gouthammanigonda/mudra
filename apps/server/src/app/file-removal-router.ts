import { randomUUID } from 'node:crypto';
import express, { type Request as ExpressRequest, type Response } from 'express';
import { fileRemovalInput } from '../domains/documents/file-removal.js';
import type { createAccountCsrf } from '../domains/identity/account-csrf.js';
import { resolveIdentityPeer, type IdentityPeerMode } from '../domains/identity/http-router.js';
import { removeDocumentFile } from '../infrastructure/database/file-removal-command.js';
import { createReadLifecycle } from './runtime-config-prototype.js';

const path = /^\/api\/v1\/documents\/([^/]+)\/files\/([^/]+)$/;
const bodySchema = fileRemovalInput.omit({ documentId: true, fileId: true });
const maxBytes = 4096;
const bodyBudgetMs = 3000;
const singletonHeaders = new Set([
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

type BodyResult = { kind: 'valid'; value: unknown } | { kind: 'invalid' | 'oversized' };

function sendJson(res: Response, status: number, body: unknown) {
  if (!res.destroyed && !res.headersSent) {
    res.status(status).type('application/json').end(JSON.stringify(body));
  }
}

function readBody(req: ExpressRequest): Promise<BodyResult> {
  return new Promise((resolve) => {
    const bytes = Buffer.alloc(maxBytes);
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
      req.off('aborted', onFailure);
      req.off('error', onFailure);
      resolve(result);
    }
    function onFailure() {
      finish({ kind: 'invalid' });
    }
    function onData(chunk: Buffer) {
      if (used + chunk.byteLength > maxBytes) return finish({ kind: 'oversized' });
      chunk.copy(bytes, used);
      used += chunk.byteLength;
    }
    function onEnd() {
      if (
        req.headers['content-length'] !== undefined &&
        Number(req.headers['content-length']) !== used
      )
        return finish({ kind: 'invalid' });
      try {
        const value: unknown = JSON.parse(
          new TextDecoder('utf8', { fatal: true }).decode(bytes.subarray(0, used)),
        );
        finish({ kind: 'valid', value });
      } catch {
        finish({ kind: 'invalid' });
      }
    }
    if (req.aborted || req.destroyed) return onFailure();
    if (req.readableEnded) return onEnd();
    req.once('aborted', onFailure);
    req.once('error', onFailure);
    req.once('end', onEnd);
    req.on('data', onData);
  });
}

type Options = {
  origin: string;
  csrf: Pick<ReturnType<typeof createAccountCsrf>, 'authorize'>;
  peerMode: IdentityPeerMode;
  pool: Parameters<typeof removeDocumentFile>[0];
  admit: (
    userId: string,
    peer: string,
  ) => Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }>;
};

// Explicit controlled composition only; no public startup path mounts this router.
export function createFileRemovalComposition(options: Options) {
  const lifecycle = createReadLifecycle(async () => {});
  const router = express.Router({ caseSensitive: true, strict: true });
  const handle = async (req: ExpressRequest, res: Response) => {
    const requestId = String(res.getHeader('X-Request-Id') ?? randomUUID());
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const fail = (status: number, code: string, currentRevision?: string) => {
      if (res.destroyed || res.headersSent) return;
      if (!req.readableEnded) res.setHeader('Connection', 'close');
      sendJson(res, status, {
        error: {
          code,
          message: 'File removal request could not be completed',
          requestId,
          ...(currentRevision === undefined ? {} : { currentRevision }),
        },
      });
    };
    const invalid = () => fail(400, 'INVALID_REQUEST');
    const match = path.exec(req.originalUrl);
    const documentId = match?.[1];
    const fileId = match?.[2];
    if (
      !documentId ||
      !fileId ||
      !fileRemovalInput.shape.documentId.safeParse(documentId).success ||
      !fileRemovalInput.shape.fileId.safeParse(fileId).success
    )
      return invalid();
    const seen = new Set<string>();
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = (req.rawHeaders[i] ?? '').toLowerCase();
      if (!singletonHeaders.has(name)) continue;
      if (seen.has(name)) return invalid();
      seen.add(name);
    }
    const length = req.headers['content-length'];
    const transfer = req.headers['transfer-encoding'];
    const cookie = req.headers.cookie ?? '';
    const accountCookies = cookie
      .split(';')
      .filter((value) => value.trimStart().startsWith('__Secure-better-auth.session_token='));
    if (
      req.headers.authorization !== undefined ||
      cookie.includes(',') ||
      accountCookies.length > 1 ||
      (length !== undefined && (!/^\d+$/.test(length) || transfer !== undefined)) ||
      (transfer !== undefined && transfer.toLowerCase() !== 'chunked')
    )
      return invalid();
    if (req.headers.origin !== options.origin) return fail(403, 'INVALID_ORIGIN');
    if (
      !/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(
        req.headers['content-type'] ?? '',
      ) ||
      (req.headers['content-encoding'] !== undefined &&
        req.headers['content-encoding'].toLowerCase() !== 'identity')
    )
      return fail(415, 'UNSUPPORTED_MEDIA');
    if (length !== undefined && Number(length) > maxBytes) return fail(413, 'REQUEST_TOO_LARGE');

    try {
      let peer: string;
      try {
        peer = resolveIdentityPeer(
          req.socket.remoteAddress ?? '',
          req.rawHeaders,
          options.peerMode,
        );
      } catch {
        return fail(403, 'INVALID_ORIGIN');
      }
      const headers = new Headers();
      for (const name of ['cookie', 'origin', 'x-mudra-csrf'] as const) {
        const value = req.headers[name];
        if (typeof value === 'string') headers.set(name, value);
      }
      const auth = await options.csrf.authorize(
        new Request(options.origin + req.originalUrl, { method: 'DELETE', headers }),
      );
      if (auth.kind === 'unauthenticated') return fail(401, 'AUTHENTICATION_REQUIRED');
      if (auth.kind === 'origin') return fail(403, 'INVALID_ORIGIN');
      if (auth.kind !== 'authorized') return fail(403, 'CSRF_INVALID');
      if (!auth.account.emailVerified) return fail(403, 'FORBIDDEN');

      const body = await readBody(req);
      if (body.kind === 'oversized') return fail(413, 'REQUEST_TOO_LARGE');
      if (body.kind !== 'valid') return invalid();
      const parsed = bodySchema.safeParse(body.value);
      if (!parsed.success) return invalid();
      const admission = await options.admit(auth.account.userId, peer);
      if (!admission.allowed) {
        if (!Number.isSafeInteger(admission.retryAfterSeconds) || admission.retryAfterSeconds < 1)
          return fail(503, 'TEMPORARY_UNAVAILABLE');
        res.setHeader('Retry-After', String(admission.retryAfterSeconds));
        return fail(429, 'RATE_LIMIT');
      }
      if (req.aborted || res.destroyed) return;
      const result = await removeDocumentFile(options.pool, auth.account, {
        documentId,
        fileId,
        ...parsed.data,
      });
      if (result.kind === 'denied') return fail(404, 'RESOURCE_UNAVAILABLE');
      if (result.kind === 'revision-conflict')
        return fail(409, 'REVISION_CONFLICT', result.currentRevision);
      if (result.kind === 'invalid-state') return fail(409, 'INVALID_STATE');
      if (result.kind === 'dependency-unavailable') return fail(503, 'TEMPORARY_UNAVAILABLE');
      if (result.kind !== 'written') return invalid();
      sendJson(res, 200, {
        data: { revision: result.revision, updatedAt: result.updatedAt },
      });
    } catch {
      return fail(503, 'TEMPORARY_UNAVAILABLE');
    }
  };
  router.delete(path, async (req, res) => {
    try {
      await lifecycle.run(() => handle(req, res));
    } catch {
      if (res.headersSent || res.destroyed) return;
      const requestId = String(res.getHeader('X-Request-Id') ?? randomUUID());
      res.setHeader('X-Request-Id', requestId);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      sendJson(res, 503, {
        error: {
          code: 'TEMPORARY_UNAVAILABLE',
          message: 'File removal request could not be completed',
          requestId,
        },
      });
    }
  });
  return { router, stopAndDrain: lifecycle.stopAndDrain };
}

export function createFileRemovalRouter(options: Options) {
  return createFileRemovalComposition(options).router;
}
