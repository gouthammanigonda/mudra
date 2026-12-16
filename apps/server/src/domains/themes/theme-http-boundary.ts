import { randomUUID } from 'node:crypto';
import type { Pool } from 'mysql2';
import {
  changeThemePreference,
  createTheme,
  deleteTheme,
  readThemes,
  updateTheme,
} from '../../infrastructure/database/theme-repository.js';
import type { createAccountCsrf } from '../identity/account-csrf.js';
import type { createRateLimiter } from '../identity/rate-limit.js';
import {
  changeThemePreferenceRequest,
  createThemeRequest,
  deleteThemeRequest,
  themeIdParameter,
  updateThemeRequest,
} from './theme-requests.js';
import {
  ThemeReplayConflict,
  validThemeOperationKey,
  type createThemeFingerprinter,
} from './theme-idempotency.js';
import { ThemeRuleError } from './theme-rules.js';

type Limiter = ReturnType<typeof createRateLimiter>;
type Policy = Parameters<Limiter['consume']>[0];

interface Config {
  origin: string;
  pool: Pool;
  fingerprinter: ReturnType<typeof createThemeFingerprinter>;
  csrf: Pick<ReturnType<typeof createAccountCsrf>, 'resolve' | 'authorize'>;
  limiter: Pick<Limiter, 'consume'>;
  readPolicy: Policy;
  writePolicy: Policy;
  maxBodyBytes: number;
  bodyBudgetMs: number;
}

const collection = '/api/v1/themes';
const preference = collection + '/preference';
const singletonHeaders = [
  'origin',
  'authorization',
  'content-type',
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'x-mudra-csrf',
  'idempotency-key',
];

function ambiguousTransport(headers: Headers): boolean {
  const cookie = headers.get('cookie') ?? '';
  const length = headers.get('content-length');
  const transfer = headers.get('transfer-encoding');
  return (
    singletonHeaders.some((name) => headers.get(name)?.includes(',')) ||
    cookie.includes(',') ||
    cookie
      .split(';')
      .filter((part) => part.trimStart().startsWith('__Secure-better-auth.session_token=')).length >
      1 ||
    (length !== null && (!/^\d+$/.test(length) || transfer !== null)) ||
    (transfer !== null && transfer.toLowerCase() !== 'chunked')
  );
}

async function readJson(request: Request, config: Config) {
  const type = request.headers.get('content-type') ?? '';
  const encoding = request.headers.get('content-encoding')?.toLowerCase();
  if (
    !/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(type) ||
    (encoding !== undefined && encoding !== 'identity')
  ) {
    return { kind: 'unsupported' } as const;
  }
  const length = request.headers.get('content-length');
  if (length !== null && Number(length) > config.maxBodyBytes) {
    return { kind: 'oversized' } as const;
  }
  if (!request.body) return { kind: 'invalid' } as const;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(config.maxBodyBytes);
  let used = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Body timed out')), config.bodyBudgetMs);
  });
  try {
    for (;;) {
      const next = await Promise.race([reader.read(), timeout]);
      if (next.done) break;
      if (used + next.value.byteLength > bytes.length) return { kind: 'oversized' } as const;
      bytes.set(next.value, used);
      used += next.value.byteLength;
    }
    if (length !== null && Number(length) !== used) return { kind: 'invalid' } as const;
    const value: unknown = JSON.parse(
      new TextDecoder('utf8', { fatal: true }).decode(bytes.subarray(0, used)),
    );
    return { kind: 'valid', value } as const;
  } catch {
    return { kind: 'invalid' } as const;
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}

// Unmounted candidate. Policy values and trusted ingress composition must be
// reviewed before activation. All operations remain unmounted.
export function createThemeHttpBoundary(config: Config) {
  const origin = new URL(config.origin);
  if (
    origin.origin !== config.origin ||
    origin.protocol !== 'https:' ||
    !Number.isSafeInteger(config.maxBodyBytes) ||
    config.maxBodyBytes < 1 ||
    config.maxBodyBytes > 100_000 ||
    !Number.isSafeInteger(config.bodyBudgetMs) ||
    config.bodyBudgetMs < 1 ||
    config.bodyBudgetMs > 30_000
  ) {
    throw new Error('Invalid theme boundary configuration');
  }
  return async (request: Request): Promise<Response> => {
    const requestId = randomUUID();
    const headers = new Headers({
      'cache-control': 'private, no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'x-request-id': requestId,
    });
    const fail = (status: number, code: string) =>
      Response.json(
        { error: { code, message: 'Theme request could not be completed', requestId } },
        { status, headers },
      );
    try {
      const url = new URL(request.url);
      const read = request.method === 'GET' && url.pathname === collection;
      const writePreference = request.method === 'PUT' && url.pathname === preference;
      const id = themeIdParameter.safeParse(url.pathname.slice(collection.length + 1));
      const writeTheme =
        request.method === 'PUT' && url.pathname.startsWith(collection + '/') && id.success;
      const create = request.method === 'POST' && url.pathname === collection;
      const remove =
        request.method === 'DELETE' && url.pathname.startsWith(collection + '/') && id.success;
      if (!read && !writePreference && !writeTheme && !create && !remove) {
        return fail(404, 'RESOURCE_UNAVAILABLE');
      }
      if (
        ambiguousTransport(request.headers) ||
        url.search !== '' ||
        (read &&
          (request.body ||
            request.headers.has('transfer-encoding') ||
            Number(request.headers.get('content-length')) > 0))
      ) {
        return fail(400, 'INVALID_REQUEST');
      }
      const suppliedOrigin = request.headers.get('origin');
      if (
        url.origin !== config.origin ||
        ((!read || suppliedOrigin !== null) && suppliedOrigin !== config.origin)
      ) {
        return fail(403, 'INVALID_ORIGIN');
      }
      const auth = read ? await config.csrf.resolve(request) : await config.csrf.authorize(request);
      let account: { userId: string; sessionId: string };
      if (!auth) return fail(401, 'AUTHENTICATION_REQUIRED');
      if ('kind' in auth) {
        if (auth.kind === 'unauthenticated') return fail(401, 'AUTHENTICATION_REQUIRED');
        if (auth.kind === 'origin') return fail(403, 'INVALID_ORIGIN');
        if (auth.kind !== 'authorized') return fail(403, 'CSRF_INVALID');
        account = auth.account;
      } else {
        account = auth;
      }
      const admission = await config.limiter.consume(
        read ? config.readPolicy : config.writePolicy,
        [account.userId],
      );
      if (!admission.allowed) {
        headers.set('retry-after', String(admission.retryAfterSeconds));
        return fail(429, 'RATE_LIMIT');
      }
      const respond = (
        result: { kind: 'denied' } | { kind: 'authorized'; value: unknown },
        status = 200,
      ) =>
        result.kind === 'authorized'
          ? Response.json({ data: result.value }, { headers, status })
          : fail(401, 'AUTHENTICATION_REQUIRED');
      if (read) return respond(await readThemes(config.pool, account));
      const body = await readJson(request, config);
      if (body.kind === 'unsupported') return fail(415, 'UNSUPPORTED_MEDIA');
      if (body.kind === 'oversized') return fail(413, 'REQUEST_TOO_LARGE');
      if (body.kind !== 'valid') return fail(400, 'INVALID_REQUEST');
      if (create || remove) {
        const key = request.headers.get('idempotency-key');
        if (!validThemeOperationKey(key)) return fail(400, 'INVALID_REQUEST');
        if (create) {
          const parsed = createThemeRequest.safeParse(body.value);
          if (!parsed.success) return fail(422, 'VALIDATION_FAILED');
          return respond(
            await createTheme(config.pool, account, config.fingerprinter, key, parsed.data),
            201,
          );
        }
        const parsed = deleteThemeRequest.safeParse(body.value);
        if (!parsed.success) return fail(422, 'VALIDATION_FAILED');
        if (!id.success) return fail(404, 'RESOURCE_UNAVAILABLE');
        return respond(
          await deleteTheme(config.pool, account, config.fingerprinter, key, id.data, parsed.data),
        );
      }
      if (writePreference) {
        const parsed = changeThemePreferenceRequest.safeParse(body.value);
        if (!parsed.success) return fail(422, 'VALIDATION_FAILED');
        return respond(
          await changeThemePreference(
            config.pool,
            account,
            parsed.data.expectedRevision,
            parsed.data.preference,
          ),
        );
      }
      const parsed = updateThemeRequest.safeParse(body.value);
      if (!parsed.success) return fail(422, 'VALIDATION_FAILED');
      if (!id.success) return fail(404, 'RESOURCE_UNAVAILABLE');
      const { expectedPreferenceRevision, ...input } = parsed.data;
      return respond(
        await updateTheme(config.pool, account, id.data, {
          ...input,
          ...(expectedPreferenceRevision === undefined ? {} : { expectedPreferenceRevision }),
        }),
      );
    } catch (error) {
      if (error instanceof ThemeReplayConflict) return fail(409, 'IDEMPOTENCY_CONFLICT');
      if (error instanceof ThemeRuleError) {
        if (error.kind === 'unavailable') return fail(404, 'RESOURCE_UNAVAILABLE');
        if (error.kind === 'validation') return fail(422, 'VALIDATION_FAILED');
        return fail(
          409,
          error.message === 'Revision conflict' ? 'REVISION_CONFLICT' : 'INVALID_STATE',
        );
      }
      return fail(503, 'TEMPORARY_UNAVAILABLE');
    }
  };
}
