import { randomUUID } from 'node:crypto';
import express, { type Request as ExpressRequest, type Response } from 'express';
import { draftId, draftMaxBytes } from '../domains/documents/draft.js';
import type { createAccountCsrf } from '../domains/identity/account-csrf.js';
import { resolveIdentityPeer, type IdentityPeerMode } from '../domains/identity/http-router.js';
import { documentDraft } from '../infrastructure/database/draft-command.js';
import { readBoundedJson } from './bounded-json.js';
import { createReadLifecycle } from './runtime-config-prototype.js';

const route = /^\/api\/v1\/documents\/([^/]+)\/draft$/;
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

type Options = {
  origin: string;
  csrf: Pick<ReturnType<typeof createAccountCsrf>, 'resolve' | 'authorize'>;
  peerMode: IdentityPeerMode;
  pool: Parameters<typeof documentDraft>[0];
  admit: (
    userId: string,
    peer: string,
  ) => Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }>;
};

export function createDraftComposition(options: Options) {
  const lifecycle = createReadLifecycle(async () => {});
  const router = express.Router({ caseSensitive: true, strict: true });
  const dispatch = async (req: ExpressRequest, res: Response) => {
    const requestId = String(res.getHeader('X-Request-Id') ?? randomUUID());
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const fail = (status: number, code: string, currentRevision?: string) => {
      if (res.destroyed || res.headersSent) return;
      if (!req.readableEnded) res.setHeader('Connection', 'close');
      res.status(status).json({
        error: {
          code,
          message: 'Draft request could not be completed',
          requestId,
          ...(currentRevision === undefined ? {} : { currentRevision }),
        },
      });
    };
    const handle = async () => {
      const match = route.exec(req.originalUrl);
      const id = draftId.safeParse(match?.[1]);
      if (!id.success) return fail(400, 'INVALID_REQUEST');
      const seen = new Set<string>();
      for (let i = 0; i < req.rawHeaders.length; i += 2) {
        const name = req.rawHeaders[i]!.toLowerCase();
        if (!singletonHeaders.has(name)) continue;
        if (seen.has(name)) return fail(400, 'INVALID_REQUEST');
        seen.add(name);
      }
      const {
        cookie = '',
        origin,
        authorization,
        'content-length': length,
        'transfer-encoding': transfer,
      } = req.headers;
      if (
        authorization !== undefined ||
        cookie.includes(',') ||
        cookie
          .split(';')
          .filter((value) => value.trimStart().startsWith('__Secure-better-auth.session_token='))
          .length > 1 ||
        (length !== undefined && (!/^\d+$/.test(length) || transfer !== undefined)) ||
        (transfer !== undefined && transfer.toLowerCase() !== 'chunked')
      )
        return fail(400, 'INVALID_REQUEST');
      const write = req.method === 'PUT';
      if ((write || origin !== undefined) && origin !== options.origin)
        return fail(403, 'INVALID_ORIGIN');
      if (write) {
        const encoding = req.headers['content-encoding']?.toLowerCase();
        if (
          !/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(
            req.headers['content-type'] ?? '',
          ) ||
          (encoding !== undefined && encoding !== 'identity')
        )
          return fail(415, 'UNSUPPORTED_MEDIA');
        if (length !== undefined && Number(length) > draftMaxBytes)
          return fail(413, 'REQUEST_TOO_LARGE');
      }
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
      const headers = new Headers({ cookie });
      if (origin !== undefined) headers.set('origin', origin);
      const csrf = req.headers['x-mudra-csrf'];
      if (typeof csrf === 'string') headers.set('x-mudra-csrf', csrf);
      const request = new Request(options.origin + req.originalUrl, {
        method: write ? 'PUT' : 'GET',
        headers,
      });
      const auth = write ? await options.csrf.authorize(request) : null;
      if (auth && auth.kind !== 'authorized') {
        if (auth.kind === 'unauthenticated') return fail(401, 'AUTHENTICATION_REQUIRED');
        return fail(403, auth.kind === 'origin' ? 'INVALID_ORIGIN' : 'CSRF_INVALID');
      }
      const account = auth ? auth.account : await options.csrf.resolve(request);
      if (!account) return fail(401, 'AUTHENTICATION_REQUIRED');
      if (!account.emailVerified) return fail(403, 'FORBIDDEN');
      let input: unknown;
      if (write) {
        const admitted = await options.admit(account.userId, peer);
        if (!admitted.allowed) {
          if (!Number.isSafeInteger(admitted.retryAfterSeconds) || admitted.retryAfterSeconds < 1)
            return fail(503, 'TEMPORARY_UNAVAILABLE');
          res.setHeader('Retry-After', String(admitted.retryAfterSeconds));
          return fail(429, 'RATE_LIMIT');
        }
        const body = await readBoundedJson(req, draftMaxBytes, 3000);
        if (body.kind === 'oversized') return fail(413, 'REQUEST_TOO_LARGE');
        if (body.kind !== 'valid') return fail(400, 'INVALID_REQUEST');
        input = body.value;
      }
      if (req.aborted || res.destroyed) return;
      const result = await documentDraft(options.pool, account, id.data, input);
      if (result.kind === 'denied') return fail(404, 'RESOURCE_UNAVAILABLE');
      if (result.kind === 'invalid-request') return fail(400, 'INVALID_REQUEST');
      if (result.kind === 'invalid-state') return fail(409, 'INVALID_STATE');
      if (result.kind === 'revision-conflict')
        return fail(409, 'REVISION_CONFLICT', result.currentRevision);
      if (result.kind === 'written' && !res.destroyed) res.status(200).json({ data: result.draft });
    };
    try {
      await lifecycle.run(handle);
    } catch {
      fail(503, 'TEMPORARY_UNAVAILABLE');
    }
  };
  router.get(route, dispatch);
  router.put(route, dispatch);
  return { router, stopAndDrain: lifecycle.stopAndDrain };
}
