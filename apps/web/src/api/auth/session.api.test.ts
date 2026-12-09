import { afterEach, expect, test, vi } from 'vitest';
import { getSession, signOut } from './session.api';

const proof = 'a'.repeat(43);
const user = {
  id: 'synthetic',
  name: 'Test User',
  email: 'test@example.invalid',
  emailVerified: false,
};
const session = { user, session: { expiresAt: '2026-12-16T00:00:00.000Z' }, csrfToken: proof };

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => vi.unstubAllGlobals());

test('session bootstrap uses the passive approved route and supports cancellation', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response({ data: session }));
  vi.stubGlobal('fetch', fetchMock);
  const signal = new AbortController().signal;
  await expect(getSession(signal)).resolves.toEqual(session);
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/auth/get-session',
    expect.objectContaining({ method: 'GET', signal, credentials: 'same-origin' }),
  );
  const headers = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
  expect(headers.get('X-Mudra-CSRF')).toBe('bootstrap');
});

test('absent session is not an API failure', async () => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(response({ data: null })));
  await expect(getSession()).resolves.toBeNull();
});

test.each([
  { ...session, csrfToken: 'invalid' },
  { ...session, session: { expiresAt: 'invalid' } },
  { ...session, user: { ...user, emailVerified: 'false' } },
  { ...session, session: null },
])('rejects malformed session responses', async (data) => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(response({ data })));
  await expect(getSession()).rejects.toMatchObject({ code: 'INVALID_API_RESPONSE' });
});

test('session errors are not treated as anonymous sessions', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(response({ error: { code: 'UNAVAILABLE' } }, 503)),
  );
  await expect(getSession()).rejects.toMatchObject({ status: 503 });
});

test('sign-out uses session-bound proof and requires a positive acknowledgement', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response({ data: { success: true } }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(signOut({ kind: 'session', token: proof })).resolves.toBeUndefined();
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/auth/sign-out',
    expect.objectContaining({ method: 'POST', body: '{}' }),
  );
  expect((fetchMock.mock.calls[0]?.[1]?.headers as Headers).get('X-Mudra-CSRF')).toBe(proof);
});

test('explicit anonymous sign-out sends bootstrap proof', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response({ data: { success: true } }));
  vi.stubGlobal('fetch', fetchMock);
  await signOut({ kind: 'bootstrap' });
  expect((fetchMock.mock.calls[0]?.[1]?.headers as Headers).get('X-Mudra-CSRF')).toBe('bootstrap');
});

test('failed sign-out does not retry or silently downgrade proof', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(response({ error: { code: 'FORBIDDEN' } }, 403));
  vi.stubGlobal('fetch', fetchMock);
  await expect(signOut({ kind: 'session', token: proof })).rejects.toMatchObject({ status: 403 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('ambiguous or negative acknowledgement is not confirmed logout', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(response({ data: { success: false } })),
  );
  await expect(signOut({ kind: 'session', token: proof })).rejects.toMatchObject({
    code: 'INVALID_API_RESPONSE',
  });
});
