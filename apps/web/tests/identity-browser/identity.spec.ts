import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const origin = 'https://127.0.0.1:3443';
const email = 'browser-owner@example.invalid';
const password = 'Synthetic-browser-password-123';
const replacement = 'Synthetic-browser-password-456';
const sessionName = '__Secure-better-auth.session_token';

type Data = {
  user?: { id: string; email: string; emailVerified: boolean };
  csrfToken?: string;
  authorizationUrl?: string;
  signInMethods?: string[];
  name?: string;
};
type Result = { status: number; data: Data | null; noStore: boolean };

async function api(
  page: Page,
  path: string,
  method = 'GET',
  body?: object,
  csrf = 'bootstrap',
): Promise<Result> {
  return page.evaluate(
    async ({ path, method, body, csrf }) => {
      const response = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: { 'x-mudra-csrf': csrf, ...(body ? { 'content-type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const value = await response.json();
      return {
        status: response.status,
        data: value.data ?? null,
        noStore: response.headers.get('cache-control')?.includes('no-store') ?? false,
      };
    },
    { path, method, body, csrf },
  );
}

const session = (page: Page) => api(page, '/api/auth/get-session');
async function csrf(page: Page) {
  const proof = (await session(page)).data?.csrfToken;
  if (!proof) throw new Error('Expected account CSRF proof');
  return proof;
}

async function provider(
  context: BrowserContext,
  mode: 'signin' | 'link' | 'cancel' | 'restricted',
) {
  await context.unrouteAll({ behavior: 'wait' });
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.origin === 'https://foreign.example.invalid') {
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Foreign origin</title>',
      });
    }
    if (url.origin !== 'https://accounts.google.com' || url.pathname !== '/o/oauth2/v2/auth')
      return route.abort();
    const state = url.searchParams.get('state');
    const challenge = url.searchParams.get('code_challenge');
    if (
      !state ||
      !challenge ||
      url.searchParams.get('redirect_uri') !== origin + '/api/auth/callback/google'
    )
      return route.abort();
    const callback = new URL('/api/auth/callback/google', origin);
    callback.searchParams.set('state', state);
    if (mode === 'cancel') callback.searchParams.set('error', 'access_denied');
    else callback.searchParams.set('code', mode + '.' + challenge);
    // Navigate from a different site, exercising the browser's actual Lax-cookie policy.
    await route.fulfill({
      contentType: 'text/html',
      body:
        '<!doctype html><a href="' +
        callback.href.replaceAll('&', '&amp;') +
        '">Continue synthetic provider</a>',
    });
  });
}

async function navigateProvider(page: Page, result: Result, destination: string) {
  expect(result.status).toBe(200);
  if (!result.data?.authorizationUrl) throw new Error('Missing authorization URL');
  await page.goto(result.data.authorizationUrl);
  await page.getByRole('link', { name: 'Continue synthetic provider' }).click();
  await expect(page).toHaveURL(origin + destination);
}

async function assertSessionCookie(context: BrowserContext, page: Page) {
  const cookie = (await context.cookies(origin)).find((value) => value.name === sessionName);
  expect(
    Boolean(cookie?.httpOnly && cookie.secure && cookie.sameSite === 'Lax' && cookie.path === '/'),
  ).toBe(true);
  expect(await page.evaluate((name) => document.cookie.includes(name + '='), sessionName)).toBe(
    false,
  );
}

async function openMail(page: Page, purpose: 'verify' | 'reset' | 'restricted-verify') {
  const endpoint = '/fixture/inbox/' + purpose;
  await expect
    .poll(() => page.evaluate(async (path) => (await fetch(path)).status, endpoint), {
      timeout: 10000,
    })
    .toBe(200);
  const url = await page.evaluate(
    async (path) => (await (await fetch(path)).json()).url as string,
    endpoint,
  );
  expect(new URL(url).search).toBe('');
  await page.goto(url);
  const token = await page.evaluate(() => {
    const value = new URLSearchParams(location.hash.slice(1)).get('token');
    history.replaceState(null, '', location.pathname);
    return value;
  });
  if (!token) throw new Error('Missing synthetic email proof');
  return token;
}

test('HTTPS browser identity, verification, linking, recovery and isolation', async ({
  browser,
  page,
  context,
}) => {
  await provider(context, 'cancel');
  await page.goto(origin);
  expect((await session(page)).data).toBeNull();
  await navigateProvider(
    page,
    await api(page, '/api/auth/google/start', 'POST', {}),
    '/sign-in?error=google_sign_in_failed',
  );
  expect((await session(page)).data).toBeNull();

  const signup = await api(page, '/api/auth/sign-up/email', 'POST', {
    name: 'Browser owner',
    email,
    password,
  });
  expect(signup.status).toBe(200);
  expect(signup.noStore).toBe(true);
  await assertSessionCookie(context, page);
  expect((await session(page)).data?.user?.emailVerified).toBe(false);
  const verify = await openMail(page, 'verify');
  expect((await session(page)).data?.user?.emailVerified).toBe(false);
  expect(
    (await api(page, '/api/auth/verification/confirm', 'POST', { token: verify })).status,
  ).toBe(200);
  expect(
    (await api(page, '/api/auth/verification/confirm', 'POST', { token: verify })).status,
  ).toBe(422);
  expect((await session(page)).data?.user?.emailVerified).toBe(true);

  const proof = await csrf(page);
  await navigateProvider(
    page,
    await api(page, '/api/auth/google/link/start', 'POST', { currentPassword: password }, proof),
    '/settings/profile?google=failed',
  );
  expect(await csrf(page)).toBe(proof);
  expect((await api(page, '/api/v1/me')).data?.signInMethods).toEqual(['emailPassword']);

  expect((await api(page, '/api/v1/me', 'PATCH', { name: 'Rejected' })).status).toBe(403);
  expect((await api(page, '/api/v1/me', 'PATCH', { name: 'Updated owner' }, proof)).status).toBe(
    200,
  );
  expect((await api(page, '/api/v1/me')).data?.name).toBe('Updated owner');

  await page.goto('https://foreign.example.invalid/');
  const blocked = await page.evaluate(
    async ({ origin, proof }) => {
      try {
        await fetch(origin + '/api/v1/me', {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'content-type': 'application/json', 'x-mudra-csrf': proof },
          body: JSON.stringify({ name: 'Cross-origin mutation' }),
        });
        return false;
      } catch {
        return true;
      }
    },
    { origin, proof },
  );
  expect(blocked).toBe(true);
  await page.goto(origin);
  expect((await api(page, '/api/v1/me')).data?.name).toBe('Updated owner');

  const other = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    await provider(other, 'cancel');
    const otherPage = await other.newPage();
    await otherPage.goto(origin);
    expect(
      (await api(otherPage, '/api/auth/sign-in/email', 'POST', { email, password })).status,
    ).toBe(200);
    expect(
      (await api(otherPage, '/api/v1/me', 'PATCH', { name: 'Wrong session proof' }, proof)).status,
    ).toBe(403);

    await provider(context, 'link');
    await navigateProvider(
      page,
      await api(page, '/api/auth/google/link/start', 'POST', { currentPassword: password }, proof),
      '/settings/profile?google=linked',
    );
    await assertSessionCookie(context, page);
    expect((await api(page, '/api/v1/me')).data?.signInMethods).toEqual([
      'emailPassword',
      'google',
    ]);
    expect((await session(otherPage)).data).toBeNull();
    const rotated = await csrf(page);
    expect(rotated !== proof).toBe(true);
    expect((await api(page, '/api/v1/me', 'PATCH', { name: 'Stale proof' }, proof)).status).toBe(
      403,
    );
    expect((await api(page, '/api/auth/sign-out', 'POST', {}, rotated)).status).toBe(200);
    expect((await session(page)).data).toBeNull();

    await navigateProvider(
      page,
      await api(page, '/api/auth/google/start', 'POST', {}),
      '/dashboard',
    );
    expect((await session(page)).data?.user?.email).toBe(email);
    expect((await api(page, '/api/v1/me')).data?.name).toBe('Updated owner');
    expect((await api(page, '/api/auth/sign-out', 'POST', {}, await csrf(page))).status).toBe(200);

    expect((await api(page, '/api/auth/recovery/request', 'POST', { email })).status).toBe(202);
    const reset = await openMail(page, 'reset');
    expect(
      (
        await api(page, '/api/auth/recovery/confirm', 'POST', {
          token: reset,
          newPassword: replacement,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api(page, '/api/auth/recovery/confirm', 'POST', {
          token: reset,
          newPassword: replacement,
        })
      ).status,
    ).toBe(422);
    expect((await api(page, '/api/auth/sign-in/email', 'POST', { email, password })).status).toBe(
      401,
    );
    expect(
      (await api(page, '/api/auth/sign-in/email', 'POST', { email, password: replacement })).status,
    ).toBe(200);
    await assertSessionCookie(context, page);
    expect((await api(page, '/api/auth/sign-out', 'POST', {}, await csrf(page))).status).toBe(200);

    await provider(context, 'signin');
    await navigateProvider(
      page,
      await api(page, '/api/auth/google/start', 'POST', {}),
      '/dashboard',
    );
    expect((await session(page)).data?.user?.email).toBe('browser-google@example.invalid');
    expect((await api(page, '/api/v1/me')).data?.signInMethods).toEqual(['google']);
    await assertSessionCookie(context, page);
    expect((await api(page, '/api/auth/sign-out', 'POST', {}, await csrf(page))).status).toBe(200);

    if (process.env.MUDRA_TEST_HOSTED_PROXY === '1') {
      // This is a separate sign-in scenario. Let the production provider-start
      // limiter's ten-second window expire before the next synthetic start.
      await new Promise((resolve) => setTimeout(resolve, 10_500));
    }
    await provider(context, 'restricted');
    await navigateProvider(
      page,
      await api(page, '/api/auth/google/start', 'POST', {}),
      '/verify-email',
    );
    const restrictedUser = (await session(page)).data?.user;
    expect(restrictedUser?.email).toBe('browser-restricted@example.invalid');
    expect(restrictedUser?.emailVerified).toBe(false);
    const restrictedProof = await openMail(page, 'restricted-verify');
    expect((await session(page)).data?.user?.emailVerified).toBe(false);
    expect(
      (await api(page, '/api/auth/verification/confirm', 'POST', { token: restrictedProof }))
        .status,
    ).toBe(200);
    expect((await session(page)).data?.user?.emailVerified).toBe(true);
  } finally {
    await other.close();
  }
});
