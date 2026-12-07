import { z } from 'zod';
import type { Pool } from 'mysql2/promise';
import type { createIdentity } from './identity.js';
import { checkSessionActivity } from './session-activity.js';
import type { createSignupVerification } from './signup-verification.js';
import type { RateDecision } from './rate-limit.js';

const userProjection = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
});
const sessionProjection = z.object({
  id: z.string(),
  userId: z.string(),
  expiresAt: z.string(),
});
const authenticated = z.object({ user: userProjection, session: sessionProjection });
const credentials = z.strictObject({
  email: z
    .email()
    .max(254)
    .transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
});
const registration = credentials.extend({
  name: z.string().trim().min(1).max(120),
  password: z.string().min(12).max(128),
});

export type AuthAction = 'sign-up/email' | 'sign-in/email' | 'sign-out' | 'get-session';
interface BoundaryConfig {
  auth: ReturnType<typeof createIdentity>;
  database: Pool;
  origin: string;
  // Required in full composition; isolated core tests can omit it.
  signupVerification?: ReturnType<typeof createSignupVerification>;
  // Mandatory gate; transport must provide a canonical, trusted client IP.
  admit: (action: AuthAction, ip: string, email?: string) => Promise<RateDecision>;
}

function json(status: number, body: unknown, cookies: string[] = [], retryAfter?: number) {
  const headers = new Headers({
    'cache-control': 'private, no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
  });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  if (retryAfter !== undefined) headers.set('retry-after', String(retryAfter));
  return Response.json(body, { status, headers });
}

function failure(status: number, code: string) {
  return json(status, { code, message: 'Authentication request could not be completed' });
}

// Candidate browser boundary. No wildcard forwarding or bearer authorization.
export function createIdentityBoundary(config: BoundaryConfig) {
  return async (request: Request, trustedIp: string): Promise<Response> => {
    try {
      const url = new URL(request.url);
      if (url.origin !== config.origin || url.search || request.headers.has('authorization')) {
        return failure(400, 'INVALID_REQUEST');
      }
      const path = url.pathname;
      let action: AuthAction;
      if (path === '/api/auth/get-session') action = 'get-session';
      else if (path === '/api/auth/sign-in/email') action = 'sign-in/email';
      else if (path === '/api/auth/sign-up/email') action = 'sign-up/email';
      else if (path === '/api/auth/sign-out') action = 'sign-out';
      else return failure(404, 'RESOURCE_UNAVAILABLE');

      const read = action === 'get-session';
      if (request.method !== (read ? 'GET' : 'POST')) return failure(405, 'INVALID_METHOD');
      if (!read && request.headers.get('origin') !== config.origin) {
        return failure(403, 'INVALID_ORIGIN');
      }
      if (
        read &&
        request.headers.has('origin') &&
        request.headers.get('origin') !== config.origin
      ) {
        return failure(403, 'INVALID_ORIGIN');
      }

      let body: object | undefined;
      let email: string | undefined;
      if (!read) {
        if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') {
          return failure(415, 'UNSUPPORTED_MEDIA');
        }
        // A transport-level streaming/body limit is also mandatory before public mounting.
        const raw = await request.text();
        if (Buffer.byteLength(raw) > 8192) return failure(413, 'REQUEST_TOO_LARGE');
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          return failure(400, 'INVALID_REQUEST');
        }
        const schema =
          action === 'sign-up/email'
            ? registration
            : action === 'sign-in/email'
              ? credentials
              : z.strictObject({});
        const validated = schema.safeParse(parsed);
        if (!validated.success) return failure(400, 'INVALID_REQUEST');
        body = validated.data;
        if ('email' in validated.data && typeof validated.data.email === 'string') {
          email = validated.data.email;
        }
      }

      const decision = await config.admit(action, trustedIp, email);
      if (!decision.allowed) {
        return json(
          429,
          { code: 'RATE_LIMIT', message: 'Try again later' },
          [],
          decision.retryAfterSeconds,
        );
      }

      const headers = new Headers();
      const cookie = request.headers.get('cookie');
      if (cookie) headers.set('cookie', cookie);
      if (!read) {
        headers.set('origin', config.origin);
        headers.set('content-type', 'application/json');
      }
      const raw = await config.auth.handler(
        new Request(config.origin + path, {
          method: request.method,
          headers,
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
      );
      if (!raw.ok) {
        if (raw.status >= 500) return failure(503, 'TEMPORARY_UNAVAILABLE');
        if (raw.status === 429) return failure(429, 'RATE_LIMIT');
        return failure(action === 'sign-in/email' ? 401 : 400, 'AUTHENTICATION_FAILED');
      }
      const cookies = raw.headers.getSetCookie();
      if (action === 'sign-out') return json(200, { success: true }, cookies);
      const payload: unknown = await raw.json();
      if (read) {
        if (payload === null) return json(200, null, cookies);
        const result = authenticated.parse(payload);
        const active = await checkSessionActivity(
          config.database,
          { sessionId: result.session.id, userId: result.user.id },
          false,
        );
        if (!active || result.session.userId !== result.user.id) return json(200, null);
        return json(
          200,
          { user: result.user, session: { expiresAt: result.session.expiresAt } },
          cookies,
        );
      }
      const result = z.object({ user: userProjection }).parse(payload);
      if (action === 'sign-in/email') await decision.releaseOnSuccess?.();
      if (action === 'sign-up/email' && !result.user.emailVerified && config.signupVerification) {
        // Registration is already committed. Do not turn a delivery failure into a false signup failure.
        try {
          await config.signupVerification(result.user, cookies, trustedIp);
        } catch {
          /* no raw token/cookie/provider logs; resend remains available */
        }
      }
      return json(200, { user: result.user }, cookies);
    } catch {
      return failure(503, 'TEMPORARY_UNAVAILABLE');
    }
  };
}
