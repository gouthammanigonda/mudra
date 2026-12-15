import express from 'express';
import { randomUUID } from 'node:crypto';
import { resolveIdentityPeer, type IdentityPeerMode } from '../identity/http-router.js';
import type { createRuntimeConfigHttpBoundary } from './http-boundary.js';

const path = '/api/v1/config/limits';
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

// Read-only transport adapter for controlled composition. No admin paths are mounted.
export function createRuntimeConfigReadRouter(
  origin: string,
  handle: ReturnType<typeof createRuntimeConfigHttpBoundary>,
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
      res
        .status(status)
        .type('application/json')
        .end(
          JSON.stringify({
            error: { code, message: 'Configuration request could not be completed', requestId },
          }),
        );
    }

    const rawPath = req.originalUrl.split('?')[0];
    if (rawPath !== path) {
      reject(404, 'RESOURCE_UNAVAILABLE');
      return;
    }
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      reject(405, 'INVALID_METHOD');
      return;
    }
    const seen = new Set<string>();
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = (req.rawHeaders[i] ?? '').toLowerCase();
      if (!singletonHeaders.has(name)) continue;
      if (seen.has(name)) {
        reject(400, 'INVALID_REQUEST');
        return;
      }
      seen.add(name);
    }
    if (
      req.originalUrl !== path ||
      req.headers.authorization !== undefined ||
      req.headers['transfer-encoding'] !== undefined ||
      (req.headers['content-length'] !== undefined && req.headers['content-length'] !== '0') ||
      (req.headers['content-encoding'] !== undefined &&
        req.headers['content-encoding'] !== 'identity')
    ) {
      reject(400, 'INVALID_REQUEST');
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
      for (const name of ['origin', 'cookie'] as const) {
        const value = req.headers[name];
        if (typeof value === 'string') headers.set(name, value);
      }
      // Do not trust the incoming Host or forwarded headers to construct the target.
      const response = await handle(new Request(origin + path, { headers }), peer);
      if (response.headers.has('set-cookie')) {
        reject(503, 'TEMPORARY_UNAVAILABLE');
        return;
      }
      const body = Buffer.from(await response.arrayBuffer());
      for (const [name, value] of response.headers) res.setHeader(name, value);
      res.status(response.status).end(body);
    } catch {
      reject(503, 'TEMPORARY_UNAVAILABLE');
    }
  });
  return router;
}
