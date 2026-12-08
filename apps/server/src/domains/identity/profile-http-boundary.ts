import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { createAccountCsrf } from './account-csrf.js';
import type { createAccountProfile } from './account-profile.js';
import type { createRateLimiter } from './rate-limit.js';

export const profilePath = '/api/v1/me';

const profileBody = z.strictObject({ name: z.string().trim().min(1).max(120) });
const writePolicy = { name: 'profile-write-ip-v1', limit: 30, windowSeconds: 900 };

interface Config {
  csrf: Pick<ReturnType<typeof createAccountCsrf>, 'resolve' | 'authorize'>;
  profile: ReturnType<typeof createAccountProfile>;
  limiter: Pick<ReturnType<typeof createRateLimiter>, 'consume'>;
}

export function createProfileHttpBoundary(config: Config) {
  return async (request: Request, ip: string): Promise<Response> => {
    const requestId = randomUUID();
    const headers = new Headers({
      'cache-control': 'private, no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'x-request-id': requestId,
    });
    const fail = (status: number, code: string) =>
      Response.json(
        { error: { code, message: 'Profile request could not be completed', requestId } },
        { status, headers },
      );
    const respond = async (account: { userId: string; sessionId: string }, name?: string) => {
      const profile = await config.profile(account, name);
      return profile
        ? Response.json({ data: profile }, { headers })
        : fail(401, 'AUTHENTICATION_REQUIRED');
    };
    try {
      if (request.method === 'GET') {
        const account = await config.csrf.resolve(request);
        return account ? await respond(account) : fail(401, 'AUTHENTICATION_REQUIRED');
      }
      if (request.method !== 'PATCH') {
        headers.set('allow', 'GET, PATCH');
        return fail(405, 'INVALID_METHOD');
      }
      const contentType = request.headers.get('content-type')?.trim().toLowerCase() ?? '';
      if (!/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/.test(contentType))
        return fail(415, 'UNSUPPORTED_MEDIA');
      let value: unknown;
      try {
        value = await request.json();
      } catch {
        return fail(400, 'INVALID_REQUEST');
      }
      const input = profileBody.safeParse(value);
      if (!input.success) return fail(400, 'INVALID_REQUEST');

      const authorization = await config.csrf.authorize(request);
      if (authorization.kind === 'unauthenticated') return fail(401, 'AUTHENTICATION_REQUIRED');
      if (authorization.kind === 'origin') return fail(403, 'INVALID_ORIGIN');
      if (authorization.kind !== 'authorized') return fail(403, 'CSRF_INVALID');
      const admitted = await config.limiter.consume(writePolicy, [ip]);
      if (!admitted.allowed) {
        headers.set('retry-after', String(admitted.retryAfterSeconds));
        return fail(429, 'RATE_LIMIT');
      }
      return await respond(authorization.account, input.data.name);
    } catch {
      return fail(503, 'TEMPORARY_UNAVAILABLE');
    }
  };
}
