import { describe, expect, it, vi } from 'vitest';
import { createDeletionHttpBoundary, deletionConfirmationPath } from './deletion-http-boundary.js';

const origin = 'https://mudra.example.invalid';
const ip = '192.0.2.1';
const account = {
  userId: 'fixture-user',
  sessionId: 'fixture-session',
  email: 'fixture@example.invalid',
  emailVerified: false,
  name: 'Fixture',
  expiresAt: '2030-01-01T00:00:00.000Z',
};
const input = { method: 'emailCode', code: '12345678', confirmation: 'DELETE' };
type Config = Parameters<typeof createDeletionHttpBoundary>[0];

function setup() {
  const authorize = vi.fn<Config['csrf']['authorize']>(async () => ({
    kind: 'authorized',
    account,
  }));
  const issue = vi.fn<Config['service']['issue']>(async () => ({ kind: 'accepted' }));
  const remove = vi.fn<Config['service']['remove']>(async () => ({ kind: 'complete' }));
  return {
    authorize,
    issue,
    remove,
    handle: createDeletionHttpBoundary({ origin, csrf: { authorize }, service: { issue, remove } }),
  };
}

function request(
  path = '/api/v1/me',
  method = 'DELETE',
  body: unknown = input,
  overrides: Record<string, string> = {},
) {
  return new Request(origin + path, {
    method,
    headers: {
      origin,
      cookie: 'fixture=account; guest=independent',
      'content-type': 'application/json',
      'x-mudra-csrf': 'a'.repeat(43),
      ...overrides,
    },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
  });
}

describe('DEL-P02 controlled deletion HTTP boundary', () => {
  it('rejects malformed inputs, wrong methods and origin before invoking the service', async () => {
    const f = setup();
    for (const [req, status] of [
      [request('/api/v1/me', 'GET'), 405],
      [request('/api/v1/me?userId=other'), 400],
      [request('/api/v1/me', 'DELETE', { ...input, userId: 'other' }), 400],
      [request('/api/v1/me', 'DELETE', input, { origin: 'https://other.invalid' }), 403],
      [request('/api/v1/me', 'DELETE', input, { 'content-type': 'text/plain' }), 415],
      [request(deletionConfirmationPath, 'POST', { email: account.email }), 400],
    ] as const)
      expect((await f.handle(req, ip)).status).toBe(status);
    expect(f.authorize).not.toHaveBeenCalled();
    expect(f.issue).not.toHaveBeenCalled();
    expect(f.remove).not.toHaveBeenCalled();
  });

  it('requires an authenticated account and session-bound CSRF proof', async () => {
    const f = setup();
    f.authorize.mockResolvedValueOnce({ kind: 'unauthenticated' });
    expect((await f.handle(request(), ip)).status).toBe(401);
    f.authorize.mockResolvedValueOnce({ kind: 'csrf' });
    expect((await f.handle(request(), ip)).status).toBe(403);
    expect(f.remove).not.toHaveBeenCalled();
  });

  it('issues a generic accepted response without returning confirmation secrets', async () => {
    const f = setup();
    const response = await f.handle(request(deletionConfirmationPath, 'POST', {}), ip);
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ data: { status: 'accepted' } });
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(f.issue).toHaveBeenCalledWith(account, ip);
  });

  it('only clears the account cookie on independently confirmed pending or complete outcomes', async () => {
    const f = setup();
    f.remove.mockResolvedValueOnce({ kind: 'pending' });
    const pending = await f.handle(request(), ip);
    expect(pending.status).toBe(202);
    expect(await pending.json()).toEqual({ data: { status: 'pending' } });
    const complete = await f.handle(request(), ip);
    expect(complete.status).toBe(204);
    expect(await complete.text()).toBe('');
    for (const response of [pending, complete]) {
      expect(response.headers.getSetCookie()).toEqual([
        '__Secure-better-auth.session_token=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax',
      ]);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
    }
  });

  it('never acknowledges an unconfirmed intent or exposes dependency errors', async () => {
    const f = setup();
    for (const [kind, status] of [
      ['unconfirmed', 503],
      ['conflict', 409],
      ['denied', 403],
    ] as const) {
      f.remove.mockResolvedValueOnce({ kind });
      const response = await f.handle(request(), ip);
      expect(response.status).toBe(status);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
    f.remove.mockRejectedValueOnce(new Error('private synthetic dependency detail'));
    const response = await f.handle(request(), ip);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('private synthetic dependency detail');
    f.remove.mockResolvedValueOnce({ kind: 'limited', retryAfterSeconds: 17 });
    const limited = await f.handle(request(), ip);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('17');
  });
});
