import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { z } from 'zod';
import { currentPasswordSchema } from './password-policy.js';
import type { createAccountCsrf } from './account-csrf.js';
import type { createIdentity } from './identity.js';
import type { createRateLimiter } from './rate-limit.js';
import type { createSignupVerification } from './signup-verification.js';
import type { createGoogleLink } from './google-link.js';

export const googleLinkStartPath = '/api/auth/google/link/start';
export const googleStartPath = '/api/auth/google/start';
export const googleCallbackPath = '/api/auth/callback/google';
export const googleCallbackMaxBytes = 4096;

const stateName = '__Secure-better-auth.state';
export const linkStateName = '__Secure-better-auth.link_state';
export const accountSessionName = '__Secure-better-auth.session_token';
const googleAuthorization = 'https://accounts.google.com/o/oauth2/v2/auth';
const failurePath = '/sign-in?error=google_sign_in_failed';
export const linkSuccessPath = '/settings/profile?google=linked';
export const linkFailurePath = '/settings/profile?google=failed';
const dashboardPath = '/dashboard';
const verificationPath = '/verify-email';
const signedValue = /^[A-Za-z0-9._~%=-]+$/;
const callbackMetadata = new Set([
  'scope',
  'authuser',
  'prompt',
  'hd',
  'iss',
  'error_description',
  'error_uri',
]);
const startBody = z.strictObject({});
const linkStartBody = z.strictObject({ currentPassword: currentPasswordSchema });
const startOutput = z.object({ url: z.url() });

interface Config {
  origin: string;
  clientId: string;
  auth: Pick<ReturnType<typeof createIdentity>, 'handler'>;
  csrf: Pick<ReturnType<typeof createAccountCsrf>, 'inspect'>;
  limiter: Pick<ReturnType<typeof createRateLimiter>, 'consume'>;
  callback: (request: Request, state: string) => Promise<Response>;
  signupVerification: ReturnType<typeof createSignupVerification>;
  link: ReturnType<typeof createGoogleLink>;
}

export function safeCookie(cookie: string, name: string, clear = false): string | undefined {
  const [pair, ...attributes] = cookie.split(';').map((part) => part.trim());
  if (!pair?.startsWith(name + '=')) return;
  const value = pair.slice(name.length + 1);
  const flags = new Set(attributes.map((part) => part.toLowerCase()));
  if (
    !['secure', 'httponly', 'path=/', 'samesite=lax'].every((flag) => flags.has(flag)) ||
    attributes.some((part) => /^domain\s*=/i.test(part)) ||
    (clear ? value !== '' || !flags.has('max-age=0') : !signedValue.test(value))
  )
    return;
  return pair;
}

function stateCookieFromRequest(request: Request, name = stateName) {
  const matches = (request.headers.get('cookie') ?? '')
    .split(';')
    .map((value) => value.trim())
    .filter((value) => value.startsWith(name + '='));
  const cookie = matches[0];
  return matches.length === 1 && cookie && signedValue.test(cookie.slice(name.length + 1))
    ? cookie
    : null;
}

function callbackParams(url: URL): URLSearchParams | null {
  if (Buffer.byteLength(url.pathname + url.search) > googleCallbackMaxBytes) return null;
  const seen = new Set<string>();
  for (const [key, value] of url.searchParams) {
    const invalidCharacter = [...value].some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127 || code === 65533;
    });
    if (seen.has(key) || !value || invalidCharacter) return null;
    if (!['state', 'code', 'error'].includes(key) && !callbackMetadata.has(key)) return null;
    seen.add(key);
  }
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');
  if (!state || !/^[A-Za-z0-9_-]{16,512}$/.test(state) || Boolean(code) === Boolean(error))
    return null;
  if (code && (code.length > 2048 || !/^[\x21-\x7E]+$/.test(code))) return null;
  if (error && !/^[a-z_]{1,64}$/.test(error)) return null;
  const issuer = url.searchParams.get('iss');
  if (issuer !== null && issuer !== 'https://accounts.google.com') return null;
  // Provider metadata is optional and never reaches the library or a redirect.
  if (code) return new URLSearchParams({ code, state });
  return error ? new URLSearchParams({ error, state }) : null;
}

function authorizationUrl(value: string, config: Pick<Config, 'origin' | 'clientId'>) {
  const url = new URL(value);
  const params = url.searchParams;
  const scopes = params.get('scope')?.split(' ').sort().join(' ');
  if (
    url.origin + url.pathname !== googleAuthorization ||
    url.username ||
    url.password ||
    url.hash ||
    params.get('client_id') !== config.clientId ||
    params.get('redirect_uri') !== config.origin + googleCallbackPath ||
    params.get('response_type') !== 'code' ||
    params.get('code_challenge_method') !== 'S256' ||
    params.get('access_type') !== 'online' ||
    !params.get('state') ||
    !params.get('code_challenge') ||
    scopes !== 'email openid profile'
  )
    throw new Error('Unexpected provider authorization response');
  return url.href;
}

export async function validatedGoogleStart(
  response: Response,
  config: Pick<Config, 'origin' | 'clientId'>,
  cookieName: string,
) {
  if (!response.ok) throw new Error('Google authorization unavailable');
  const url = authorizationUrl(startOutput.parse(await response.json()).url, config);
  const cookies = response.headers
    .getSetCookie()
    .filter((cookie) => safeCookie(cookie, cookieName));
  const state = new URL(url).searchParams.get('state');
  if (cookies.length !== 1 || !state) throw new Error('Google state unavailable');
  return { url, state, cookie: cookies[0]! };
}

export function createGoogleHttpBoundary(config: Config) {
  async function account(cookie: string | null) {
    if (!cookie) return null;
    return config.csrf.inspect(
      new Request(config.origin + '/api/auth/get-session', {
        headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
      }),
    );
  }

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
        { error: { code, message: 'Authentication request could not be completed', requestId } },
        { status, headers },
      );
    const redirect = (path: string) => {
      headers.set('location', config.origin + path);
      return new Response(null, { status: 303, headers });
    };
    const url = new URL(request.url);
    if (
      url.origin !== config.origin ||
      url.hash ||
      request.headers.has('authorization') ||
      !isIP(ip)
    )
      return fail(400, 'INVALID_REQUEST');
    const isCallback = url.pathname === googleCallbackPath;
    const isLinkStart = url.pathname === googleLinkStartPath;
    const linkCookie = isCallback ? stateCookieFromRequest(request, linkStateName) : null;
    if (!isCallback && !isLinkStart && url.pathname !== googleStartPath)
      return fail(404, 'RESOURCE_UNAVAILABLE');
    const method = isCallback ? 'GET' : 'POST';
    if (request.method !== method) {
      headers.set('allow', method);
      return fail(405, 'INVALID_METHOD');
    }
    try {
      if (isCallback) {
        const params = callbackParams(url);
        const stateCookie = stateCookieFromRequest(request);
        const state = params?.get('state');
        const fallback = linkCookie && !stateCookie ? linkFailurePath : failurePath;
        if (!params || !state) return redirect(fallback);
        const admitted = await config.limiter.consume(
          { name: 'google-callback-ip-v1', limit: 60, windowSeconds: 900 },
          [ip],
        );
        if (!admitted.allowed) return redirect(fallback);
        const callbackUrl = config.origin + googleCallbackPath + '?' + params.toString();
        const link = await config.link.finish({
          state,
          callbackUrl,
          stateCookie: linkCookie,
          request,
          cancelled: params.has('error'),
        });
        if (link) {
          if (link.kind !== 'linked') return redirect(linkFailurePath);
          if (link.cookie) headers.append('set-cookie', link.cookie);
          return redirect(linkSuccessPath);
        }
        if (!stateCookie || (await account(request.headers.get('cookie'))))
          return redirect(fallback);

        const result = await config.callback(
          new Request(callbackUrl, {
            headers: { cookie: stateCookie },
          }),
          state,
        );
        const cookies = result.headers.getSetCookie();
        const clearState = cookies.filter((cookie) => safeCookie(cookie, stateName, true));
        if (clearState.length === 1) headers.append('set-cookie', clearState[0]!);
        const location = result.headers.get('location');
        const newAccount = location === config.origin + verificationPath;
        if (
          params.has('error') ||
          result.status !== 302 ||
          (!newAccount && location !== config.origin + dashboardPath)
        )
          return redirect(failurePath);
        const sessionCookies = cookies.filter((cookie) => safeCookie(cookie, accountSessionName));
        if (sessionCookies.length !== 1) return redirect(failurePath);
        const session = sessionCookies[0]!;
        const identity = await account(safeCookie(session, accountSessionName) ?? null);
        if (!identity) return redirect(failurePath);
        if (newAccount && !identity.user.emailVerified) {
          try {
            await config.signupVerification(identity.user, [session], ip);
          } catch {
            // The account is committed, and verification can be requested again.
          }
        }
        headers.append('set-cookie', session);
        return redirect(identity.user.emailVerified ? dashboardPath : verificationPath);
      }

      if (url.search) return fail(400, 'INVALID_REQUEST');
      if (request.headers.get('origin') !== config.origin) return fail(403, 'INVALID_ORIGIN');
      if (!isLinkStart && request.headers.get('x-mudra-csrf') !== 'bootstrap')
        return fail(403, 'CSRF_INVALID');
      const contentType = request.headers.get('content-type')?.trim().toLowerCase() ?? '';
      if (!/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/.test(contentType))
        return fail(415, 'UNSUPPORTED_MEDIA');
      const bytes = await request.arrayBuffer();
      if (bytes.byteLength > 8192) return fail(413, 'REQUEST_TOO_LARGE');
      let value: unknown;
      try {
        value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      } catch {
        return fail(400, 'INVALID_REQUEST');
      }
      if (isLinkStart) {
        const input = linkStartBody.safeParse(value);
        if (!input.success) return fail(400, 'INVALID_REQUEST');
        const result = await config.link.start(request, ip, input.data.currentPassword);
        if (result.kind === 'started') {
          headers.append('set-cookie', result.cookie);
          return Response.json({ data: { authorizationUrl: result.url } }, { headers });
        }
        if (result.kind === 'limited') {
          headers.set('retry-after', String(result.retryAfterSeconds));
          return fail(429, 'RATE_LIMIT');
        }
        if (result.kind === 'origin') return fail(403, 'INVALID_ORIGIN');
        if (result.kind === 'csrf') return fail(403, 'CSRF_INVALID');
        if (result.kind === 'unauthenticated') return fail(401, 'AUTHENTICATION_REQUIRED');
        if (result.kind === 'invalid-password') return fail(401, 'INVALID_CREDENTIALS');
        if (result.kind === 'conflict') return fail(409, 'LINK_CONFLICT');
        return fail(403, 'ACCOUNT_ACTION_UNAVAILABLE');
      }
      if (!startBody.safeParse(value).success) return fail(400, 'INVALID_REQUEST');
      const admitted = await config.limiter.consume(
        { name: 'google-start-ip-v1', limit: 30, windowSeconds: 900 },
        [ip],
      );
      if (!admitted.allowed) {
        headers.set('retry-after', String(admitted.retryAfterSeconds));
        return fail(429, 'RATE_LIMIT');
      }
      if (await account(request.headers.get('cookie')))
        return fail(403, 'ACCOUNT_ACTION_UNAVAILABLE');
      const response = await config.auth.handler(
        new Request(config.origin + '/api/auth/sign-in/social', {
          method: 'POST',
          headers: { origin: config.origin, 'content-type': 'application/json' },
          body: JSON.stringify({
            provider: 'google',
            callbackURL: config.origin + dashboardPath,
            // This internal marker identifies first sign-in; the boundary picks the public path.
            newUserCallbackURL: config.origin + verificationPath,
            disableRedirect: true,
          }),
        }),
      );
      if (response.status === 429) {
        const value = response.headers.get('retry-after') ?? '';
        const retry = /^\d+$/.test(value) ? Number(value) : 0;
        headers.set(
          'retry-after',
          String(Number.isSafeInteger(retry) && retry > 0 && retry <= 86400 ? retry : 60),
        );
        return fail(429, 'RATE_LIMIT');
      }
      const result = await validatedGoogleStart(response, config, stateName);
      headers.append('set-cookie', result.cookie);
      return Response.json({ data: { authorizationUrl: result.url } }, { headers });
    } catch {
      if (isCallback) return redirect(linkCookie ? linkFailurePath : failurePath);
      return fail(503, 'TEMPORARY_UNAVAILABLE');
    }
  };
}
