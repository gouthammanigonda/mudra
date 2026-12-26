import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { z } from 'zod';
import { currentPasswordSchema, newPasswordSchema } from './password-policy.js';
import type { createIdentity } from './identity.js';
import type { createAccountCsrf } from './account-csrf.js';
import type { createSignupVerification } from './signup-verification.js';
import type { createCoreAdmission } from './core-admission.js';
import type { AuthAction } from './core-admission.js';
import type { createPasswordChangeAdmission } from './password-change-admission.js';
import type { createRecoveryBridge } from './recovery-bridge.js';

const email = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((value) => value.toLowerCase());
const login = z.strictObject({ email, password: currentPasswordSchema });
const signup = login.extend({
  name: z.string().trim().min(1).max(120),
  password: newPasswordSchema,
});
const changePassword = z.strictObject({
  currentPassword: currentPasswordSchema,
  newPassword: newPasswordSchema,
});
const user = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  emailVerified: z.boolean(),
});
const paths: Readonly<Record<string, AuthAction | 'change-password'>> = {
  '/api/auth/sign-up/email': 'sign-up/email',
  '/api/auth/sign-in/email': 'sign-in/email',
  '/api/auth/get-session': 'get-session',
  '/api/auth/sign-out': 'sign-out',
  '/api/auth/change-password': 'change-password',
};
interface Config {
  origin: string;
  auth: ReturnType<typeof createIdentity>;
  guardedLogin?: (request: Request) => Promise<Response>;
  csrf: ReturnType<typeof createAccountCsrf>;
  signupVerification: ReturnType<typeof createSignupVerification>;
  admit: ReturnType<typeof createCoreAdmission>;
  passwordChange?: {
    bridge: Pick<ReturnType<typeof createRecoveryBridge>, 'changePassword'>;
    admit: ReturnType<typeof createPasswordChangeAdmission>;
  };
}

// CORE-01–03: sole core boundary. Express must enforce raw target/body limits.
export function createCoreHttpBoundary(config: Config) {
  if (new URL(config.origin).origin !== config.origin || !config.origin.startsWith('https://'))
    throw new Error('Invalid core auth origin');
  return async (request: Request, ip: string): Promise<Response> => {
    const requestId = randomUUID();
    const respond = (status: number, body: unknown, cookies: string[] = [], retry?: number) => {
      const headers = new Headers({
        'cache-control': 'private, no-store',
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
        'x-request-id': requestId,
      });
      for (const cookie of cookies) headers.append('set-cookie', cookie);
      if (retry !== undefined) headers.set('retry-after', String(retry));
      return Response.json(body, { status, headers });
    };
    const fail = (status: number, code: string, retry?: number) =>
      respond(
        status,
        { error: { code, message: 'Authentication request could not be completed', requestId } },
        [],
        retry,
      );
    try {
      const url = new URL(request.url);
      if (
        url.origin !== config.origin ||
        url.search ||
        url.hash ||
        request.headers.has('authorization') ||
        !isIP(ip)
      )
        return fail(400, 'INVALID_REQUEST');
      const action = paths[url.pathname];
      if (!action || !Object.hasOwn(paths, url.pathname)) return fail(404, 'RESOURCE_UNAVAILABLE');
      if (action === 'change-password' && !config.passwordChange)
        return fail(404, 'RESOURCE_UNAVAILABLE');
      const read = action === 'get-session';
      if (request.method !== (read ? 'GET' : 'POST')) return fail(405, 'INVALID_METHOD');
      const origin = request.headers.get('origin');
      if ((!read || origin !== null) && origin !== config.origin)
        return fail(403, 'INVALID_ORIGIN');
      const supplied = request.headers.get('x-mudra-csrf');
      if (action !== 'sign-out' && action !== 'change-password' && supplied !== 'bootstrap')
        return fail(403, 'CSRF_INVALID');
      let body: object | undefined;
      let address: string | undefined;
      if (!read) {
        const contentType = request.headers.get('content-type')?.trim().toLowerCase();
        if (!contentType || !/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/.test(contentType))
          return fail(415, 'UNSUPPORTED_MEDIA');
        const bytes = await request.arrayBuffer();
        if (bytes.byteLength > 8192) return fail(413, 'REQUEST_TOO_LARGE');
        let parsed: unknown;
        try {
          parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
        } catch {
          return fail(400, 'INVALID_REQUEST');
        }
        if (action === 'change-password') {
          const service = config.passwordChange;
          if (!service) return fail(404, 'RESOURCE_UNAVAILABLE');
          const input = changePassword.safeParse(parsed);
          if (!input.success) return fail(400, 'INVALID_REQUEST');
          const authorization = await config.csrf.authorize(request);
          if (authorization.kind === 'origin') return fail(403, 'INVALID_ORIGIN');
          if (authorization.kind === 'unauthenticated') return fail(401, 'AUTHENTICATION_REQUIRED');
          if (authorization.kind !== 'authorized') return fail(403, 'CSRF_INVALID');
          const cookie = request.headers.get('cookie');
          if (!cookie) return fail(401, 'AUTHENTICATION_REQUIRED');
          if (!authorization.account.emailVerified) return fail(403, 'ACCOUNT_ACTION_UNAVAILABLE');
          const admission = await service.admit(ip, authorization.account.userId);
          if (!admission.allowed) return fail(429, 'RATE_LIMIT', admission.retryAfterSeconds);
          const outcome = await service.bridge.changePassword(
            authorization.account,
            cookie,
            input.data.currentPassword,
            input.data.newPassword,
          );
          if (outcome.kind === 'unauthenticated') return fail(401, 'AUTHENTICATION_REQUIRED');
          if (outcome.kind === 'ineligible') return fail(403, 'ACCOUNT_ACTION_UNAVAILABLE');
          if (outcome.kind === 'invalid-credentials') return fail(401, 'INVALID_CREDENTIALS');
          if (outcome.kind !== 'changed') return fail(503, 'TEMPORARY_UNAVAILABLE');
          try {
            await admission.releaseOnSuccess?.();
          } catch {
            /* committed change; retain reservation, do not misreport failure */
          }
          return respond(200, { data: { success: true } }, [outcome.cookie]);
        }
        if (action === 'sign-out') {
          if (!z.strictObject({}).safeParse(parsed).success) return fail(400, 'INVALID_REQUEST');
          body = {};
        } else {
          const result = (action === 'sign-up/email' ? signup : login).safeParse(parsed);
          if (!result.success) return fail(400, 'INVALID_REQUEST');
          body = result.data;
          address = result.data.email;
        }
      }
      const decision = await config.admit(action, ip, address);
      if (!decision.allowed) return fail(429, 'RATE_LIMIT', decision.retryAfterSeconds);
      if (read) return respond(200, { data: await config.csrf.inspect(request) });
      if (action === 'sign-out') {
        const authorization = await config.csrf.authorize(request);
        if (authorization.kind === 'origin') return fail(403, 'INVALID_ORIGIN');
        if (
          authorization.kind !== 'authorized' &&
          !(authorization.kind === 'unauthenticated' && supplied === 'bootstrap')
        )
          return fail(403, 'CSRF_INVALID');
      }
      const headers = new Headers({ origin: config.origin, 'content-type': 'application/json' });
      // Only logout forwards ambient cookie. Login/signup establish a fresh library session.
      const cookie = request.headers.get('cookie');
      if (action === 'sign-out' && cookie) headers.set('cookie', cookie);
      const upstream = new Request(config.origin + url.pathname, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const raw =
        action === 'sign-in/email' && config.guardedLogin
          ? await config.guardedLogin(upstream)
          : await config.auth.handler(upstream);
      if (!raw.ok) {
        if (raw.status === 429) {
          const retry = Number(raw.headers.get('retry-after'));
          return fail(
            429,
            'RATE_LIMIT',
            Number.isSafeInteger(retry) && retry > 0 && retry <= 86400 ? retry : 60,
          );
        }
        if (action === 'sign-out' || raw.status >= 500) return fail(503, 'TEMPORARY_UNAVAILABLE');
        return fail(action === 'sign-in/email' ? 401 : 400, 'AUTHENTICATION_FAILED');
      }
      const cookies = raw.headers.getSetCookie();
      if (action === 'sign-out') return respond(200, { data: { success: true } }, cookies);
      const result = z.object({ user }).parse(await raw.json());
      if (action === 'sign-in/email') {
        try {
          await decision.releaseOnSuccess?.();
        } catch {
          /* retain reservation, not false failure */
        }
      } else if (!result.user.emailVerified) {
        try {
          await config.signupVerification(result.user, cookies, ip);
        } catch {
          /* committed signup; resend available */
        }
      }
      return respond(200, { data: { user: result.user } }, cookies);
    } catch {
      return fail(503, 'TEMPORARY_UNAVAILABLE');
    }
  };
}
