import { describe, expect, it, vi } from 'vitest';
import { createCoreHttpBoundary } from './core-http-boundary.js';
import { createRecoveryHttpBoundary } from './recovery-http-boundary.js';
import { createGoogleHttpBoundary } from './google-http-boundary.js';
import { createProfileHttpBoundary } from './profile-http-boundary.js';

const origin = 'https://mudra.example.invalid';
const peer = '192.0.2.55';
const proof = 'a'.repeat(43);
const account = {
  userId: 'fixture-user',
  sessionId: 'fixture-session',
  name: 'Fixture',
  email: 'fixture@example.invalid',
  emailVerified: true,
  expiresAt: '2030-01-01T00:00:00.000Z',
};
const user = { id: account.userId, name: account.name, email: account.email, emailVerified: true };
const profile = { ...user, signInMethods: ['emailPassword'], canChangePassword: true };
const allowed = { allowed: true, retryAfterSeconds: 0 };
const limited = { allowed: false, retryAfterSeconds: 17 };

function fixture() {
  const handler = vi.fn(async () => Response.json({ user }));
  const authorize = vi.fn(async () => ({ kind: 'authorized', account }));
  const inspect = vi.fn(async () => ({
    user,
    session: { expiresAt: account.expiresAt },
    csrfToken: proof,
  }));
  const admit = vi.fn(async () => allowed);
  const refund = vi.fn(async () => {});
  const signupVerification = vi.fn(async () => {});
  const changePassword = vi.fn(async () => ({
    kind: 'changed',
    cookie: '__Secure-better-auth.session_token=fixture; Secure; HttpOnly; SameSite=Lax; Path=/',
  }));
  const csrf = { authorize, inspect, resolve: vi.fn(async () => account) };
  const core = createCoreHttpBoundary({
    origin,
    auth: { handler },
    csrf,
    admit,
    signupVerification,
    passwordChange: { bridge: { changePassword }, admit },
  } as unknown as Parameters<typeof createCoreHttpBoundary>[0]);
  const recover = vi.fn(async () => ({ kind: 'accepted' }));
  const resend = vi.fn(async () => ({ kind: 'accepted' }));
  const resolveCurrentUser = vi.fn(async () => account.userId);
  const reset = vi.fn(async () => true);
  const verify = vi.fn(async () => true);
  const reserveFailure = vi.fn(async () => ({ ...allowed, releaseOnSuccess: refund }));
  const recovery = createRecoveryHttpBoundary({
    origin,
    request: { request: recover },
    verification: { csrf, service: { verification: resend } },
    gate: { resolveCurrentUser },
    bridge: { reset, verify },
    limiter: { reserveFailure },
  } as unknown as Parameters<typeof createRecoveryHttpBoundary>[0]);
  const linkStart = vi.fn(async () => ({ kind: 'invalid-password' }));
  const linkFinish = vi.fn(async () => ({ kind: 'denied' }));
  const google = createGoogleHttpBoundary({
    origin,
    clientId: 'fixture-client',
    auth: { handler },
    csrf,
    limiter: { consume: admit },
    callback: handler,
    signupVerification,
    link: { start: linkStart, finish: linkFinish },
  } as unknown as Parameters<typeof createGoogleHttpBoundary>[0]);
  const readProfile = vi.fn(async () => profile);
  const me = createProfileHttpBoundary({
    csrf,
    profile: readProfile,
    limiter: { consume: admit },
  } as unknown as Parameters<typeof createProfileHttpBoundary>[0]);
  return {
    core,
    recovery,
    google,
    me,
    handler,
    authorize,
    inspect,
    admit,
    signupVerification,
    changePassword,
    recover,
    resend,
    resolveCurrentUser,
    reset,
    verify,
    reserveFailure,
    refund,
    linkStart,
    linkFinish,
    readProfile,
  };
}

function request(
  path: string,
  body: unknown,
  method = 'POST',
  csrf = 'bootstrap',
  headers: Record<string, string> = {},
) {
  return new Request(origin + path, {
    method,
    headers: { origin, 'content-type': 'application/json', 'x-mudra-csrf': csrf, ...headers },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
  });
}

async function safeError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  expect(response.headers.getSetCookie()).toEqual([]);
  expect(await response.json()).toEqual({
    error: { code, message: expect.any(String), requestId: response.headers.get('x-request-id') },
  });
}

describe('F-02 isolated identity HTTP contracts', () => {
  const signup = { name: 'Fixture', email: account.email, password: 'a'.repeat(12) };
  const login = { email: account.email, password: 'a'.repeat(12) };
  const passwordChange = { currentPassword: login.password, newPassword: 'b'.repeat(12) };

  it('rejects unexpected identity fields across all eleven JSON write operations', async () => {
    const f = fixture();
    const cases = [
      [f.core, '/api/auth/sign-up/email', signup],
      [f.core, '/api/auth/sign-in/email', login],
      [f.core, '/api/auth/sign-out', {}],
      [f.core, '/api/auth/change-password', passwordChange],
      [f.recovery, '/api/auth/recovery/request', { email: account.email }],
      [f.recovery, '/api/auth/recovery/confirm', { token: 'fixture', newPassword: login.password }],
      [f.recovery, '/api/auth/verification/request', {}],
      [f.recovery, '/api/auth/verification/confirm', { token: 'fixture' }],
      [f.google, '/api/auth/google/start', {}],
      [f.google, '/api/auth/google/link/start', { currentPassword: login.password }],
      [f.me, '/api/v1/me', { name: 'Fixture' }],
    ] as const;
    for (const [boundary, path, body] of cases) {
      await safeError(
        await boundary(
          request(path, { ...body, userId: 'other' }, path === '/api/v1/me' ? 'PATCH' : 'POST'),
          peer,
        ),
        400,
        'INVALID_REQUEST',
      );
    }
    for (const dependency of [
      f.handler,
      f.admit,
      f.authorize,
      f.recover,
      f.resend,
      f.reset,
      f.verify,
      f.linkStart,
      f.readProfile,
    ])
      expect(dependency).not.toHaveBeenCalled();
  });

  it('projects session and profile reads without mutation or raw session identifiers', async () => {
    const f = fixture();
    const session = await f.core(request('/api/auth/get-session', undefined, 'GET'), peer);
    expect(session.status).toBe(200);
    expect(await session.json()).toEqual({
      data: { user, session: { expiresAt: account.expiresAt }, csrfToken: proof },
    });
    const me = await f.me(request('/api/v1/me', undefined, 'GET'), peer);
    expect(me.status).toBe(200);
    expect(await me.json()).toEqual({ data: profile });
    expect(f.handler).not.toHaveBeenCalled();
    expect(f.readProfile).toHaveBeenCalledWith(account, undefined);
  });

  it('uses fixed callback failure redirect without forwarding malformed provider data', async () => {
    const f = fixture();
    const result = await f.google(
      request('/api/auth/callback/google?state=invalid&code=fixture', undefined, 'GET'),
      peer,
    );
    expect(result.status).toBe(303);
    expect(result.headers.get('location')).toBe(origin + '/sign-in?error=google_sign_in_failed');
    expect(result.headers.get('cache-control')).toBe('private, no-store');
    expect(result.headers.getSetCookie()).toEqual([]);
    expect(await result.text()).toBe('');
    expect(f.linkFinish).not.toHaveBeenCalled();
    expect(f.handler).not.toHaveBeenCalled();
  });

  it('maps dependency failure to 503 and does not acknowledge logout or issue a cookie', async () => {
    const f = fixture();
    f.handler.mockRejectedValueOnce(new Error('synthetic upstream failure'));
    await safeError(
      await f.core(request('/api/auth/sign-out', {}, 'POST', proof), peer),
      503,
      'TEMPORARY_UNAVAILABLE',
    );
  });

  it('maps unexpected upstream logout errors to 503 without claiming revocation', async () => {
    const f = fixture();
    for (const status of [400, 401, 403, 404, 500]) {
      f.handler.mockResolvedValueOnce(Response.json({ internal: 'synthetic' }, { status }));
      await safeError(
        await f.core(request('/api/auth/sign-out', {}, 'POST', proof), peer),
        503,
        'TEMPORARY_UNAVAILABLE',
      );
    }
    f.handler.mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { 'retry-after': '17' } }),
    );
    const limited = await f.core(request('/api/auth/sign-out', {}, 'POST', proof), peer);
    expect(limited.headers.get('retry-after')).toBe('17');
    await safeError(limited, 429, 'RATE_LIMIT');
  });

  it('returns the approved rate-limit envelope and Retry-After before upstream work', async () => {
    const f = fixture();
    f.admit.mockResolvedValueOnce(limited);
    const response = await f.core(request('/api/auth/sign-in/email', login), peer);
    expect(response.headers.get('retry-after')).toBe('17');
    await safeError(response, 429, 'RATE_LIMIT');
    expect(f.handler).not.toHaveBeenCalled();
  });

  it('preserves committed confirmation success if refund fails', async () => {
    const f = fixture();
    f.refund.mockRejectedValueOnce(new Error('synthetic refund failure'));
    const result = await f.recovery(
      request('/api/auth/verification/confirm', { token: 'fixture' }),
      peer,
    );
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ data: { success: true } });
    expect(result.headers.getSetCookie()).toEqual([]);
    expect(f.verify).toHaveBeenCalledTimes(1);
  });

  it('checks ASCII and BMP signup limits, and checks non-BMP code-point length', async () => {
    const f = fixture();
    // F02-A02-P1: public limits count Unicode code points, not UTF-16 units.
    for (const [name, password, status] of [
      ['a', 'a'.repeat(11), 400],
      ['a', 'a'.repeat(12), 200],
      ['é'.repeat(120), 'é'.repeat(128), 200],
      ['a'.repeat(121), 'a'.repeat(12), 400],
      ['a', 'a'.repeat(129), 400],
      ['😀'.repeat(60), '😀'.repeat(6), 400],
      ['😀'.repeat(120), '😀'.repeat(12), 200],
      ['😀'.repeat(121), 'a'.repeat(12), 400],
      ['a', '😀'.repeat(128), 200],
      ['a', '😀'.repeat(129), 400],
    ] as const) {
      const result = await f.core(
        request('/api/auth/sign-up/email', { ...signup, name, password }),
        peer,
      );
      expect(result.status).toBe(status);
      if (status === 400) await safeError(result, 400, 'INVALID_REQUEST');
    }
  });

  it('characterizes non-BMP password and name maxima at the remaining write boundaries', async () => {
    const f = fixture();
    const tooLong = '😀'.repeat(129);
    await safeError(
      await f.core(request('/api/auth/sign-in/email', { ...login, password: tooLong }), peer),
      400,
      'INVALID_REQUEST',
    );
    await safeError(
      await f.core(
        request(
          '/api/auth/change-password',
          { ...passwordChange, newPassword: tooLong },
          'POST',
          proof,
        ),
        peer,
      ),
      400,
      'INVALID_REQUEST',
    );
    await safeError(
      await f.recovery(
        request('/api/auth/recovery/confirm', { token: 'fixture', newPassword: tooLong }),
        peer,
      ),
      400,
      'INVALID_REQUEST',
    );
    await safeError(
      await f.google(
        request('/api/auth/google/link/start', { currentPassword: tooLong }, 'POST', proof),
        peer,
      ),
      400,
      'INVALID_REQUEST',
    );
    await safeError(
      await f.me(request('/api/v1/me', { name: '😀'.repeat(121) }, 'PATCH', proof), peer),
      400,
      'INVALID_REQUEST',
    );
    expect(f.handler).not.toHaveBeenCalled();
    expect(f.changePassword).not.toHaveBeenCalled();
    expect(f.reset).not.toHaveBeenCalled();
    expect(f.linkStart).not.toHaveBeenCalled();
    expect(f.readProfile).not.toHaveBeenCalled();
  });
});
