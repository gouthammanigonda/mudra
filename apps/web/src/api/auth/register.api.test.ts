import { afterEach, expect, test, vi } from 'vitest';
import { registerAccount } from './register.api';

afterEach(() => vi.unstubAllGlobals());

test('registration uses the approved payload, bootstrap proof and safe user projection', async () => {
  const input = { name: 'Synthetic', email: 'new@example.invalid', password: '🙂'.repeat(12) };
  const user = { id: 'synthetic', name: input.name, email: input.email, emailVerified: false };
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
    new Response(JSON.stringify({ data: { user: { ...user, token: 'unexpected' } } }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  await expect(registerAccount(input)).resolves.toEqual(user);
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/auth/sign-up/email',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify(input),
      credentials: 'same-origin',
    }),
  );
  expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('X-Mudra-CSRF')).toBe('bootstrap');
});

test('registration rejects an invalid response without exposing backend data', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ data: { user: { id: 'synthetic' } } }), {
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
  await expect(
    registerAccount({
      name: 'Synthetic',
      email: 'new@example.invalid',
      password: 'synthetic-only',
    }),
  ).rejects.toMatchObject({ code: 'INVALID_API_RESPONSE' });
});
