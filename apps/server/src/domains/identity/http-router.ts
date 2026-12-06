import express, { type ErrorRequestHandler } from 'express';
import { isIP } from 'node:net';
import type { createIdentityBoundary } from './http-boundary.js';

const maxBytes = 8192;
const selectedHeaders = ['origin', 'content-type', 'cookie', 'authorization'] as const;

// Direct socket peers only. Reverse-proxy trust requires deployment-specific verification.
export function normalizePeerIp(address: string): string {
  const version = isIP(address);
  if (version === 4) return address;
  if (version !== 6 || address.includes('%')) throw new Error('Invalid peer address');
  const canonical = new URL('http://[' + address + ']').hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(canonical);
  if (!mapped) return canonical;
  const high = Number.parseInt(mapped[1] ?? '', 16);
  const low = Number.parseInt(mapped[2] ?? '', 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

function reject(res: express.Response, status: number, code: string) {
  res.status(status).json({ code, message: 'Authentication request could not be completed' });
}

export function createIdentityRouter(
  origin: string,
  boundary: ReturnType<typeof createIdentityBoundary>,
) {
  const router = express.Router({ caseSensitive: true, strict: true });
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  router.use((req, res, next) => {
    // Reject ambiguous singleton headers instead of accepting Node's merged representation.
    for (const name of selectedHeaders) {
      const count = req.rawHeaders.filter(
        (value, i) => i % 2 === 0 && value.toLowerCase() === name,
      ).length;
      if (count > 1) {
        reject(res, 400, 'INVALID_REQUEST');
        return;
      }
    }
    if (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity') {
      reject(res, 415, 'UNSUPPORTED_MEDIA');
      return;
    }
    next();
  });
  router.use(express.raw({ type: () => true, limit: maxBytes, inflate: false }));
  router.use(async (req, res) => {
    try {
      // Never use request Host or forwarded headers to construct the upstream URL.
      if (!req.originalUrl.startsWith('/api/auth/') || req.originalUrl.includes('\\')) {
        reject(res, 404, 'RESOURCE_UNAVAILABLE');
        return;
      }
      const ip = normalizePeerIp(req.socket.remoteAddress ?? '');
      const headers = new Headers();
      for (const name of selectedHeaders) {
        const value = req.headers[name];
        if (typeof value === 'string') headers.set(name, value);
      }
      const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (bytes.length > maxBytes) {
        reject(res, 413, 'REQUEST_TOO_LARGE');
        return;
      }
      const noBody = req.method === 'GET' || req.method === 'HEAD';
      if (noBody && bytes.length > 0) {
        reject(res, 400, 'INVALID_REQUEST');
        return;
      }
      let body: string | undefined;
      if (!noBody) {
        try {
          body = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        } catch {
          reject(res, 400, 'INVALID_REQUEST');
          return;
        }
      }
      const response = await boundary(
        new Request(origin + req.originalUrl, {
          method: req.method,
          headers,
          ...(body !== undefined ? { body } : {}),
        }),
        ip,
      );
      for (const [name, value] of response.headers) {
        if (name !== 'set-cookie') res.setHeader(name, value);
      }
      const cookies = response.headers.getSetCookie();
      if (cookies.length) res.setHeader('Set-Cookie', cookies);
      res.status(response.status).send(Buffer.from(await response.arrayBuffer()));
    } catch {
      reject(res, 503, 'TEMPORARY_UNAVAILABLE');
    }
  });
  const parserError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const status =
      typeof error === 'object' && error !== null && 'status' in error ? error.status : undefined;
    if (status === 413) reject(res, 413, 'REQUEST_TOO_LARGE');
    else if (status === 415) reject(res, 415, 'UNSUPPORTED_MEDIA');
    else reject(res, 400, 'INVALID_REQUEST');
  };
  router.use(parserError);
  return router;
}
