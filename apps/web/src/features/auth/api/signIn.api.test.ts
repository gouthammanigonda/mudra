import { afterEach, expect, test, vi } from 'vitest';
import { signIn, startGoogleSignIn } from './signIn.api';

afterEach(() => vi.unstubAllGlobals());

function success(data: unknown) {
  return new Response(JSON.stringify({ data }), {
    headers: { 'Content-Type': 'application/json' },
  });
}

test('sign-in uses the controlled contract and returns a safe identity projection', async () => {
  const user = {
    id: 'synthetic',
    name: 'Synthetic',
    email: 'test@example.invalid',
    emailVerified: false,
  };
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(success({ user: { ...user, password: 'unexpected' } }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(signIn({ email: user.email, password: 'synthetic-password' })).resolves.toEqual(
    user,
  );
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/auth/sign-in/email',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ email: user.email, password: 'synthetic-password' }),
    }),
  );
});

test('rejects malformed user responses', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(success({ user: { id: 'synthetic' } })),
  );
  await expect(
    signIn({ email: 'test@example.invalid', password: 'synthetic-password' }),
  ).rejects.toMatchObject({ code: 'INVALID_API_RESPONSE' });
});

test('Google start returns only the approved provider authorization URL', async () => {
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?state=synthetic';
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(success({ authorizationUrl: url }))
    .mockResolvedValueOnce(
      success({
        authorizationUrl:
          'https://accounts.google.com.example.invalid/o/oauth2/v2/auth?state=synthetic',
      }),
    );
  vi.stubGlobal('fetch', fetchMock);
  await expect(startGoogleSignIn()).resolves.toBe(url);
  await expect(startGoogleSignIn()).rejects.toMatchObject({ code: 'INVALID_API_RESPONSE' });
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/auth/google/start',
    expect.objectContaining({ method: 'POST', body: '{}' }),
  );
});
