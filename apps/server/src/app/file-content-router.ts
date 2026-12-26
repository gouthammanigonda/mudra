import { randomUUID } from 'node:crypto';
import express, { type Request as ExpressRequest, type Response } from 'express';
import type { Pool } from 'mysql2';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { parseByteRangeHeader } from '../domains/documents/pdf-range.js';
import type { ObjectIdentity, PrivateObjectStorage } from '../domains/documents/private-object.js';
import type { createAccountCsrf } from '../domains/identity/account-csrf.js';
import { resolveIdentityPeer, type IdentityPeerMode } from '../domains/identity/http-router.js';
import { resolveOwnerDraftOriginal } from '../infrastructure/database/owner-original-read.js';
import type { ObjectByteRange } from '../infrastructure/storage/s3-storage.js';
import { createReadLifecycle } from './runtime-config-prototype.js';

const path = /^\/api\/v1\/documents\/([^/]+)\/files\/([^/]+)\/content$/;
const idSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
const singletonHeaders = new Set([
  'host',
  'cookie',
  'origin',
  'authorization',
  'range',
  'if-range',
]);

export type ContentObjectStorage = Pick<PrivateObjectStorage, 'open'> & {
  openRange: (
    identity: ObjectIdentity,
    range: ObjectByteRange,
    signal: AbortSignal,
  ) => Promise<Readable>;
};

export function createStreamAdmission(maxConcurrent: number) {
  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1 || maxConcurrent > 64) {
    throw new RangeError('Invalid concurrent stream limit');
  }
  let active = 0;
  return async function acquire(): Promise<(() => void) | null> {
    if (active >= maxConcurrent) return null;
    active += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active -= 1;
    };
  };
}

type Options = {
  origin: string;
  csrf: Pick<ReturnType<typeof createAccountCsrf>, 'resolve'>;
  peerMode: IdentityPeerMode;
  pool: Pool;
  storage: ContentObjectStorage;
  timeoutMs: number;
  acquireAdmission?: (
    userId: string,
    peer: string,
    signal: AbortSignal,
  ) => Promise<(() => void) | null>;
  maxConcurrentStreams?: number;
};

function sendJson(res: Response, status: number, body: unknown) {
  if (!res.destroyed && !res.headersSent) {
    res.status(status).type('application/json').end(JSON.stringify(body));
  }
}

function sameOriginal(
  a: { identity: ObjectIdentity; receipt: { byteLength: number; sha256: string } },
  b: { identity: ObjectIdentity; receipt: { byteLength: number; sha256: string } },
) {
  return (
    a.identity.id === b.identity.id &&
    a.identity.key === b.identity.key &&
    a.receipt.byteLength === b.receipt.byteLength &&
    a.receipt.sha256 === b.receipt.sha256
  );
}

// Explicit controlled composition only; production entry points do not mount this route.
// Reauthorizes every full and byte-range GET without holding DB locks across provider I/O.
export function createFileContentComposition(options: Options) {
  if (
    !Number.isInteger(options.timeoutMs) ||
    options.timeoutMs < 1 ||
    options.timeoutMs > 120_000
  ) {
    throw new RangeError('Invalid content stream timeout');
  }
  const defaultAcquire = createStreamAdmission(options.maxConcurrentStreams ?? 4);
  const acquireAdmission = options.acquireAdmission ?? (() => defaultAcquire());
  const lifecycle = createReadLifecycle(async () => {});
  const router = express.Router({ caseSensitive: true, strict: true });

  const handle = async (req: ExpressRequest, res: Response) => {
    const requestId = String(res.getHeader('X-Request-Id') ?? randomUUID());
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const fail = (status: number, code: string) =>
      sendJson(res, status, {
        error: {
          code,
          message: 'Document content could not be delivered',
          requestId,
        },
      });

    const match = path.exec(req.originalUrl);
    const documentId = match?.[1];
    const fileId = match?.[2];
    if (
      !documentId ||
      !fileId ||
      !idSchema.safeParse(documentId).success ||
      !idSchema.safeParse(fileId).success
    ) {
      return fail(400, 'INVALID_REQUEST');
    }

    const seen = new Set<string>();
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = (req.rawHeaders[i] ?? '').toLowerCase();
      if (!singletonHeaders.has(name)) continue;
      if (seen.has(name)) return fail(400, 'INVALID_REQUEST');
      seen.add(name);
    }
    const cookie = req.headers.cookie ?? '';
    const accountCookies = cookie
      .split(';')
      .filter((value) => value.trimStart().startsWith('__Secure-better-auth.session_token='));
    if (
      req.headers.authorization !== undefined ||
      cookie.includes(',') ||
      accountCookies.length > 1
    ) {
      return fail(400, 'INVALID_REQUEST');
    }
    if (req.headers.origin !== undefined && req.headers.origin !== options.origin) {
      return fail(403, 'INVALID_ORIGIN');
    }

    const controller = new AbortController();
    const abort = () => controller.abort();
    const onClose = () => {
      if (!res.writableFinished) abort();
    };
    req.once('aborted', abort);
    res.once('close', onClose);
    let release: (() => void) | undefined;
    let source: Readable | undefined;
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
      if (typeof req.headers.cookie === 'string') headers.set('cookie', req.headers.cookie);
      const account = await options.csrf.resolve(
        new Request(options.origin + req.originalUrl, { method: 'GET', headers }),
      );
      if (!account) return fail(401, 'AUTHENTICATION_REQUIRED');
      if (!account.emailVerified) return fail(403, 'FORBIDDEN');

      const initial = await resolveOwnerDraftOriginal(options.pool, account, documentId, fileId);
      if (initial.kind === 'denied') return fail(404, 'RESOURCE_UNAVAILABLE');
      if (initial.kind !== 'available') return fail(503, 'TEMPORARY_UNAVAILABLE');

      const total = initial.receipt.byteLength;
      const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : undefined;
      const range = parseByteRangeHeader(rangeHeader, total);
      if (range.kind === 'unsatisfiable') {
        res.setHeader('Content-Range', `bytes */${total}`);
        if (!res.destroyed && !res.headersSent) res.status(416).end();
        return;
      }

      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(options.timeoutMs)]);
      const lease = await acquireAdmission(account.userId, peer, signal);
      if (!lease) return fail(503, 'TEMPORARY_UNAVAILABLE');
      release = lease;
      if (signal.aborted) return;

      // Recheck authority and immutable metadata after waiting for stream admission.
      const beforeOpen = await resolveOwnerDraftOriginal(options.pool, account, documentId, fileId);
      if (beforeOpen.kind === 'denied') return fail(404, 'RESOURCE_UNAVAILABLE');
      if (beforeOpen.kind !== 'available' || !sameOriginal(initial, beforeOpen)) {
        return fail(503, 'TEMPORARY_UNAVAILABLE');
      }

      source =
        range.kind === 'partial'
          ? await options.storage.openRange(
              beforeOpen.identity,
              { start: range.start, end: range.end, expectedTotal: total },
              signal,
            )
          : await options.storage.open(beforeOpen.identity, signal);

      // Final authority check immediately before committing response headers and bytes.
      const beforeCommit = await resolveOwnerDraftOriginal(
        options.pool,
        account,
        documentId,
        fileId,
      );
      if (beforeCommit.kind === 'denied') {
        source.destroy();
        source = undefined;
        return fail(404, 'RESOURCE_UNAVAILABLE');
      }
      if (beforeCommit.kind !== 'available' || !sameOriginal(initial, beforeCommit)) {
        source.destroy();
        source = undefined;
        return fail(503, 'TEMPORARY_UNAVAILABLE');
      }
      if (signal.aborted || res.destroyed) return;

      const expectedLength = range.kind === 'partial' ? range.length : total;
      const responseHeaders: Record<string, string> = {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="document.pdf"',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(expectedLength),
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'X-Request-Id': requestId,
      };
      if (range.kind === 'partial') {
        responseHeaders['Content-Range'] = `bytes ${range.start}-${range.end}/${total}`;
      }
      res.writeHead(range.kind === 'partial' ? 206 : 200, responseHeaders);

      let sent = 0;
      const bounded = new Transform({
        transform(chunk: unknown, _encoding, callback) {
          if (!Buffer.isBuffer(chunk) || chunk.length > expectedLength - sent) {
            callback(new Error('Invalid PDF stream length'));
            return;
          }
          sent += chunk.length;
          callback(null, chunk);
        },
        flush(callback) {
          callback(sent === expectedLength ? undefined : new Error('Truncated PDF stream'));
        },
      });
      await pipeline(source, bounded, res, { signal });
      source = undefined;
    } catch {
      source?.destroy();
      if (!res.headersSent && !res.destroyed) {
        return fail(503, 'TEMPORARY_UNAVAILABLE');
      }
      // Once PDF bytes are committed, abort the stream instead of appending JSON.
      res.destroy();
    } finally {
      req.off('aborted', abort);
      res.off('close', onClose);
      source?.destroy();
      release?.();
    }
  };

  router.get(path, async (req, res) => {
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
          message: 'Document content could not be delivered',
          requestId,
        },
      });
    }
  });
  return { router, stopAndDrain: lifecycle.stopAndDrain };
}

export function createFileContentRouter(options: Options) {
  return createFileContentComposition(options).router;
}
