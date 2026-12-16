import express, { type ErrorRequestHandler } from 'express';
import { isIP } from 'node:net';
import { randomUUID } from 'node:crypto';
import type { createRecoveryHttpBoundary } from './recovery-http-boundary.js';
import type { createCoreHttpBoundary } from './core-http-boundary.js';
import {
  deletionConfirmationPath,
  type createDeletionHttpBoundary,
} from './deletion-http-boundary.js';
import { profilePath, type createProfileHttpBoundary } from './profile-http-boundary.js';
import {
  googleCallbackPath,
  googleCallbackMaxBytes,
  googleStartPath,
  googleLinkStartPath,
  type createGoogleHttpBoundary,
} from './google-http-boundary.js';

const maxBytes = 8192;
const selectedHeaders = [
  'origin',
  'content-type',
  'cookie',
  'authorization',
  'x-mudra-csrf',
] as const;
const singletonHeaders = [
  ...selectedHeaders,
  'content-encoding',
  'host',
  'content-length',
  'transfer-encoding',
];
const baseCorePaths = [
  '/api/auth/get-session',
  '/api/auth/sign-in/email',
  '/api/auth/sign-up/email',
  '/api/auth/sign-out',
];
const recoveryPaths = new Set([
  '/api/auth/recovery/request',
  '/api/auth/recovery/confirm',
  '/api/auth/verification/request',
  '/api/auth/verification/confirm',
]);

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

export type IdentityPeerMode = 'direct' | 'trusted-loopback';

export function resolveIdentityPeer(
  socketAddress: string,
  rawHeaders: readonly string[],
  mode: IdentityPeerMode,
): string {
  const peer = normalizePeerIp(socketAddress);
  if (mode === 'direct') return peer;
  // Only the isolated ingress may connect to this loopback listener.
  if (peer !== '127.0.0.1') throw new Error('Untrusted ingress');
  const values: string[] = [];
  for (let i = 0; i < rawHeaders.length; i += 2) {
    if (rawHeaders[i]?.toLowerCase() === 'x-mudra-ingress-peer') {
      values.push(rawHeaders[i + 1] ?? '');
    }
  }
  if (values.length !== 1) throw new Error('Invalid ingress peer');
  return normalizePeerIp(values[0] ?? '');
}

function reject(res: express.Response, status: number, code: string) {
  const requestId = String(res.getHeader('X-Request-Id') ?? randomUUID());
  res.setHeader('X-Request-Id', requestId);
  res
    .status(status)
    .type('application/json')
    .end(
      JSON.stringify({
        error: { code, message: 'Authentication request could not be completed', requestId },
      }),
    );
}

export function createIdentityRouter(
  origin: string,
  boundary: ReturnType<typeof createCoreHttpBoundary>,
  recovery?: ReturnType<typeof createRecoveryHttpBoundary>,
  allowPasswordChange = false,
  google?: ReturnType<typeof createGoogleHttpBoundary>,
  profile?: ReturnType<typeof createProfileHttpBoundary>,
  peerMode: IdentityPeerMode = 'direct',
  deletion?: ReturnType<typeof createDeletionHttpBoundary>,
) {
  const corePaths = new Set(baseCorePaths);
  if (allowPasswordChange) corePaths.add('/api/auth/change-password');
  const googlePaths = new Set(
    google ? [googleStartPath, googleLinkStartPath, googleCallbackPath] : [],
  );
  const handles = (path: string) =>
    corePaths.has(path) ||
    recoveryPaths.has(path) ||
    googlePaths.has(path) ||
    (path === profilePath && (profile || deletion)) ||
    (path === deletionConfirmationPath && deletion);
  const router = express.Router({ caseSensitive: true, strict: true });
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  router.use((req, res, next) => {
    // Match the raw target before constructing a WHATWG URL; normalization must not grant access.
    const target = req.originalUrl;
    const rawPath = target.split('?')[0] ?? '';
    if (!handles(rawPath)) {
      reject(res, 404, 'RESOURCE_UNAVAILABLE');
      return;
    }
    const googleCallback = rawPath === googleCallbackPath;
    if (
      googleCallback
        ? Buffer.byteLength(target) > googleCallbackMaxBytes || target.includes('#')
        : target !== rawPath
    ) {
      reject(res, 400, 'INVALID_REQUEST');
      return;
    }
    if (recoveryPaths.has(rawPath) && !recovery) {
      reject(res, 404, 'RESOURCE_UNAVAILABLE');
      return;
    }
    // Reject ambiguous singleton headers instead of accepting Node's merged representation.
    for (const name of singletonHeaders) {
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
    if (req.headers.authorization !== undefined) {
      reject(res, 400, 'INVALID_REQUEST');
      return;
    }
    const methods =
      rawPath === profilePath
        ? [...(profile ? ['GET', 'PATCH'] : []), ...(deletion ? ['DELETE'] : [])]
        : [rawPath === '/api/auth/get-session' || googleCallback ? 'GET' : 'POST'];
    if (!methods.includes(req.method)) {
      res.setHeader('Allow', methods.join(', '));
      reject(res, 405, 'INVALID_METHOD');
      return;
    }
    if (peerMode === 'trusted-loopback') {
      try {
        resolveIdentityPeer(req.socket.remoteAddress ?? '', req.rawHeaders, peerMode);
      } catch {
        reject(res, 403, 'INVALID_ORIGIN');
        return;
      }
    }
    // Early rejection avoids buffering cross-origin unsafe requests.
    if (
      !googleCallback &&
      (req.method !== 'GET' || req.headers.origin !== undefined) &&
      req.headers.origin !== origin
    ) {
      reject(res, 403, 'INVALID_ORIGIN');
      return;
    }
    next();
  });
  router.use(express.raw({ type: () => true, limit: maxBytes, inflate: false }));
  router.use(async (req, res) => {
    try {
      // Never use request Host or forwarded headers to construct the upstream URL.
      const rawPath = req.originalUrl.split('?')[0] ?? '';
      if (!handles(rawPath)) {
        reject(res, 404, 'RESOURCE_UNAVAILABLE');
        return;
      }
      const ip = resolveIdentityPeer(req.socket.remoteAddress ?? '', req.rawHeaders, peerMode);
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
      let handler: ((request: Request, ip: string) => Promise<Response>) | undefined = boundary;
      if (
        rawPath === deletionConfirmationPath ||
        (rawPath === profilePath && req.method === 'DELETE')
      )
        handler = deletion;
      else if (rawPath === profilePath) handler = profile;
      else if (googlePaths.has(rawPath)) handler = google;
      else if (recoveryPaths.has(rawPath)) handler = recovery;
      if (!handler) {
        reject(res, 404, 'RESOURCE_UNAVAILABLE');
        return;
      }
      const response = await handler(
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
      // Do not let Express generate ETags or turn protected responses into 304s.
      res.status(response.status).end(Buffer.from(await response.arrayBuffer()));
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
