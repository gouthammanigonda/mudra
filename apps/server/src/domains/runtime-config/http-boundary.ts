import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { createAccountCsrf } from '../identity/account-csrf.js';
import type { createConfigurationOperator } from '../identity/configuration-operator.js';
import { currentPasswordSchema } from '../identity/password-policy.js';
import type { createPasswordChangeAdmission } from '../identity/password-change-admission.js';
import type {
  createConfigurationService,
  createConfigurationServiceV2,
} from './configuration-service.js';
import { changesInputSchema, operatorIdSchema, revisionSchema } from './limits.js';

import { policyV2ChangesSchema } from './retention-policy.js';

const patchSchema = z.strictObject({
  expectedRevision: revisionSchema,
  currentPassword: currentPasswordSchema,
  changes: changesInputSchema,
});
const patchSchemaV2 = patchSchema.extend({ changes: policyV2ChangesSchema });
const limitsPath = '/api/v1/config/limits';
const updatePath = '/api/v1/admin/config/limits';
const historyPath = '/api/v1/admin/config/history';
const maxBodyBytes = 4096;
const bodyBudgetMs = 3000;
const singleHeaders = [
  'origin',
  'authorization',
  'content-type',
  'content-encoding',
  'content-length',
  'x-mudra-csrf',
  'transfer-encoding',
];

function ambiguousTransport(headers: Headers): boolean {
  const cookie = headers.get('cookie') ?? '';
  const length = headers.get('content-length');
  const encoding = headers.get('transfer-encoding');
  const accountCookies = cookie
    .split(';')
    .filter((value) => value.trimStart().startsWith('__Secure-better-auth.session_token='));
  return (
    singleHeaders.some((name) => headers.get(name)?.includes(',')) ||
    cookie.includes(',') ||
    accountCookies.length > 1 ||
    (length !== null && (!/^\d+$/.test(length) || encoding !== null)) ||
    (encoding !== null && encoding.toLowerCase() !== 'chunked')
  );
}

async function readPatch(request: Request, version: 1 | 2) {
  const type = request.headers.get('content-type') ?? '';
  const encoding = request.headers.get('content-encoding')?.toLowerCase();
  if (
    !/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(type) ||
    (encoding !== undefined && encoding !== 'identity')
  )
    return { kind: 'unsupported' } as const;
  const length = request.headers.get('content-length');
  if (length !== null && Number(length) > maxBodyBytes) return { kind: 'oversized' } as const;
  if (!request.body) return { kind: 'invalid' } as const;

  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxBodyBytes);
  let used = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Body timed out')), bodyBudgetMs);
  });
  try {
    for (;;) {
      const next = await Promise.race([reader.read(), timeout]);
      if (next.done) break;
      if (used + next.value.byteLength > maxBodyBytes) return { kind: 'oversized' } as const;
      bytes.set(next.value, used);
      used += next.value.byteLength;
    }
    if (length !== null && Number(length) !== used) return { kind: 'invalid' } as const;
    const body: unknown = JSON.parse(
      new TextDecoder('utf8', { fatal: true }).decode(bytes.subarray(0, used)),
    );
    const result = (version === 2 ? patchSchemaV2 : patchSchema).safeParse(body);
    return result.success
      ? ({ kind: 'valid', value: result.data } as const)
      : ({ kind: 'invalid' } as const);
  } catch {
    return { kind: 'invalid' } as const;
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}

interface BoundaryConfig {
  origin: string;
  ownerId?: string;
  csrf: Pick<ReturnType<typeof createAccountCsrf>, 'resolve' | 'authorize'>;
  withVerifiedOperator: ReturnType<typeof createConfigurationOperator>;
  admitProof: ReturnType<typeof createPasswordChangeAdmission>;
}

type Config = BoundaryConfig &
  (
    | { version?: 1; limits: ReturnType<typeof createConfigurationService> }
    | { version: 2; limits: ReturnType<typeof createConfigurationServiceV2> }
  );

// In-process boundary for CR-003 test composition. Production routing does not call it.
export function createRuntimeConfigHttpBoundary(config: Config) {
  const ownerId = operatorIdSchema.optional().parse(config.ownerId);
  return async (request: Request, ip: string): Promise<Response> => {
    const requestId = randomUUID();
    const headers = new Headers({
      'cache-control': 'private, no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'x-request-id': requestId,
    });
    const fail = (status: number, code: string, currentRevision?: string) =>
      Response.json(
        {
          error: {
            code,
            message: 'Configuration request could not be completed',
            requestId,
            ...(currentRevision === undefined ? {} : { currentRevision }),
          },
        },
        { status, headers },
      );
    const unavailable = () => fail(404, 'RESOURCE_UNAVAILABLE');

    try {
      const url = new URL(request.url);
      if (![limitsPath, updatePath, historyPath].includes(url.pathname)) return unavailable();
      const isUpdate = url.pathname === updatePath;
      const isHistory = url.pathname === historyPath;
      const allowedMethod = isUpdate ? 'PATCH' : 'GET';
      if (request.method !== allowedMethod) {
        headers.set('allow', allowedMethod);
        return fail(405, 'INVALID_METHOD');
      }
      if (
        ambiguousTransport(request.headers) ||
        (!isUpdate &&
          (request.body ||
            request.headers.has('transfer-encoding') ||
            Number(request.headers.get('content-length')) > 0))
      )
        return fail(400, 'INVALID_REQUEST');
      const query = [...url.searchParams.entries()];
      const cursor = query[0];
      if (
        (query.length > 0 && !isHistory) ||
        query.length > 1 ||
        (cursor && (cursor[0] !== 'beforeRevision' || !revisionSchema.safeParse(cursor[1]).success))
      )
        return fail(400, 'INVALID_REQUEST');

      const origin = request.headers.get('origin');
      if (
        url.origin !== config.origin ||
        ((isUpdate || origin !== null) && origin !== config.origin)
      )
        return fail(403, 'INVALID_ORIGIN');

      if (!isUpdate) {
        const account = await config.csrf.resolve(request);
        if (!account) return fail(401, 'AUTHENTICATION_REQUIRED');
        if (isHistory) {
          if (!account.emailVerified || ownerId !== account.userId) return unavailable();
          return Response.json(await config.limits.listHistory(cursor?.[1]), { headers });
        }
        if (!account.emailVerified) return fail(403, 'VERIFICATION_REQUIRED');
        return Response.json({ data: await config.limits.readAdvisory() }, { headers });
      }

      const body = await readPatch(request, config.version ?? 1);
      if (body.kind === 'unsupported') return fail(415, 'UNSUPPORTED_MEDIA');
      if (body.kind === 'oversized') return fail(413, 'REQUEST_TOO_LARGE');
      if (body.kind !== 'valid') return fail(400, 'INVALID_REQUEST');
      const auth = await config.csrf.authorize(request);
      if (auth.kind === 'origin') return fail(403, 'INVALID_ORIGIN');
      if (auth.kind === 'unauthenticated') return fail(401, 'AUTHENTICATION_REQUIRED');
      if (auth.kind !== 'authorized') return fail(403, 'CSRF_INVALID');
      if (!auth.account.emailVerified || ownerId !== auth.account.userId) return unavailable();
      const cookie = request.headers.get('cookie');
      if (!cookie) return fail(401, 'AUTHENTICATION_REQUIRED');

      const admission = await config.admitProof(ip, auth.account.userId);
      if (!admission.allowed) {
        headers.set('retry-after', String(admission.retryAfterSeconds));
        return fail(429, 'RATE_LIMIT');
      }

      const { expectedRevision, currentPassword, changes } = body.value;
      const proof = await config
        .withVerifiedOperator(auth.account, cookie, currentPassword, async (tx) =>
          config.limits.writeLocked(tx, auth.account.userId, expectedRevision, changes),
        )
        .catch((error: unknown) => {
          // A lost commit result must force a fresh advisory read.
          config.limits.invalidate();
          throw error;
        });
      if (proof.kind === 'ineligible') return unavailable();
      if (proof.kind === 'unauthenticated') return fail(401, 'AUTHENTICATION_REQUIRED');
      if (proof.kind !== 'authorized') return fail(401, 'INVALID_CREDENTIALS');
      const result = proof.value;
      if (result.kind === 'conflict') return fail(409, 'REVISION_CONFLICT', result.currentRevision);
      if (result.kind === 'invalid') return fail(422, 'VALIDATION_FAILED');
      if (result.kind === 'changed') {
        config.limits.invalidate();
        try {
          await admission.releaseOnSuccess?.();
        } catch {
          // Preserve the committed outcome and keep the rate reservation on refund failure.
        }
      }
      return Response.json({ data: result.snapshot }, { headers });
    } catch {
      return fail(503, 'TEMPORARY_UNAVAILABLE');
    }
  };
}
