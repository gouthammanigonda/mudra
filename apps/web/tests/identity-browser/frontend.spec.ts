import { setTimeout as delay } from 'node:timers/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const origin = 'https://127.0.0.1:3443';
const email = 'browser-frontend@example.invalid';
const password = 'Synthetic-browser-frontend-123';
const changed = 'Synthetic-browser-frontend-456';
const reset = 'Synthetic-browser-frontend-789';

test.use({ extraHTTPHeaders: { 'X-Mudra-Test-Web': 'react' } });

async function readInbox(
  request: APIRequestContext,
  purpose: 'verify' | 'reset',
  previous?: string,
) {
  let link: string | undefined;
  await expect
    .poll(async () => {
      const response = await request.get(origin + '/fixture/inbox/frontend-' + purpose);
      if (response.ok()) link = (await response.json()).url as string;
      return Boolean(link && link !== previous);
    })
    .toBe(true);
  if (!link) throw new Error('Expected a synthetic email link');
  return link;
}

async function signIn(page: Page, credential: string) {
  await page.goto(origin + '/sign-in');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel(/^Password\b/).fill(credential);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

async function checkAccessibility(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
        .map((animation) => animation.finished),
    );
  });
  const scope = page.locator('.mudra-scope');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  const result = await new AxeBuilder({ page })
    .include('.mudra-scope')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(result.violations).toEqual([]);
}

test('React identity routes verify email, edit profile, rotate credentials, sign out and recover', async ({
  page,
  request,
}, testInfo) => {
  await page.goto(origin + '/register');
  await page.getByLabel('Full name').fill('Frontend Fixture');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel(/^Password\b/).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(origin + '/verify-email');
  await expect(page.getByText(email, { exact: true })).toBeVisible();

  const initial = await readInbox(request, 'verify');
  // The pinned provider can generate identical verification tokens in the same second.
  // A later issuance is needed to test replacement of the previous link.
  await delay(1100);
  const resend = page.waitForResponse(
    (response) =>
      response.url() === origin + '/api/auth/verification/request' && response.status() === 202,
  );
  await page.getByRole('button', { name: 'Resend verification email' }).click();
  await resend;
  const verification = await readInbox(request, 'verify', initial);

  await page.goto(initial);
  await expect(page).toHaveURL(origin + '/verify-email');
  await expect(page.getByRole('button', { name: 'Verify email', exact: true })).toBeVisible();
  const before = await page.request.get(origin + '/api/auth/get-session', {
    headers: { 'X-Mudra-CSRF': 'bootstrap' },
  });
  expect((await before.json()).data.user.emailVerified).toBe(false);
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Verification link unavailable' })).toBeVisible();

  // The newer fragment opens on the same document and must also be scrubbed.
  await page.goto(verification);
  await expect(page).toHaveURL(origin + '/verify-email');
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Continue to dashboard' })).toBeVisible();
  await page.getByRole('link', { name: 'Continue to dashboard' }).click();
  await page.getByRole('link', { name: 'Profile settings' }).click();
  await expect(page.locator('.mudra-profile-panel .ant-avatar')).toBeVisible();

  const name = page.getByLabel('Full name');
  await expect(name).toHaveValue('Frontend Fixture');
  await expect(page.getByLabel('Email address')).toHaveAttribute('readonly', '');
  await checkAccessibility(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.mudra-workspace-body')).toHaveAttribute('data-layout', 'expanded');
  await testInfo.attach('UI-009-real-profile-1440', {
    body: await page.screenshot({ fullPage: true, animations: 'disabled' }),
    contentType: 'image/png',
  });
  await page.setViewportSize({ width: 320, height: 900 });
  // The viewport resize event must reach the React workspace before measuring the mobile layout.
  await expect(page.locator('.mudra-workspace-body')).toHaveAttribute('data-layout', 'mobile');
  await checkAccessibility(page);
  await testInfo.attach('UI-009-real-profile-320', {
    body: await page.screenshot({ fullPage: true, animations: 'disabled' }),
    contentType: 'image/png',
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await name.fill('Updated Frontend Fixture');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toHaveText('Profile saved.');
  await page.reload();
  await expect(name).toHaveValue('Updated Frontend Fixture');

  const changePasswordButton = page.getByRole('button', { name: 'Change password' });
  await changePasswordButton.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(changePasswordButton).toBeFocused();
  await changePasswordButton.click();
  await expect(dialog).toBeVisible();
  // Contrast is evaluated once the dialog and its ancestors have finished opening.
  await expect
    .poll(() =>
      dialog.evaluate((node) => {
        for (let element: Element | null = node; element; element = element.parentElement) {
          if (element.getAnimations().some((animation) => animation.playState === 'running')) {
            return false;
          }
          if (getComputedStyle(element).opacity !== '1') return false;
        }
        return true;
      }),
    )
    .toBe(true);
  await checkAccessibility(page);
  await dialog.getByLabel('Current password').fill(password);
  await dialog.getByLabel('New password').fill(changed);
  await dialog.getByLabel('Confirm password').fill(changed);
  await dialog.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed', { exact: true })).toBeVisible();
  await expect(name).toHaveValue('Updated Frontend Fixture');

  await page.getByRole('button', { name: /^Account menu/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(origin + '/sign-in');
  await signIn(page, changed);
  await expect(page).toHaveURL(origin + '/dashboard');

  await page.goto(origin + '/forgot-password');
  const acknowledgement =
    'If an eligible account exists, we will send password reset instructions.';
  await page.getByLabel('Email address').fill('unknown-frontend@example.invalid');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status')).toHaveText(acknowledgement);
  await page.getByLabel('Email address').fill(email);
  await expect(page.getByRole('status')).toHaveText('');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status')).toHaveText(acknowledgement);
  const resetLink = await readInbox(request, 'reset');

  await page.goto(resetLink);
  await expect(page).toHaveURL(origin + '/reset-password');
  await page.getByLabel('New password').fill(reset);
  await page.getByLabel('Confirm password').fill('Mismatch-only');
  await page.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(page.getByLabel('Confirm password')).toBeFocused();
  await page.getByLabel('Confirm password').fill(reset);
  await page.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Password reset.');

  await page.goto(origin + '/settings/profile');
  await expect(page).toHaveURL(origin + '/sign-in');
  await signIn(page, changed);
  await expect(page.getByRole('alert')).toContainText('Unable to sign in');
  await signIn(page, reset);
  await expect(page).toHaveURL(origin + '/dashboard');
});

for (const width of [320, 1440]) {
  test(
    'Public identity screens reflow and pass automated accessibility at ' + width + 'px',
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const path of [
        '/sign-in',
        '/register',
        '/verify-email',
        '/forgot-password',
        '/reset-password#token=synthetic',
      ]) {
        await page.goto(origin + path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await checkAccessibility(page);
      }
    },
  );
}

test('Google throttling requires another user action and Google sign-in reaches the dashboard', async ({
  page,
}) => {
  const startPath = origin + '/api/auth/google/start';
  let starts = 0;
  page.on('request', (request) => {
    if (request.url() === startPath && request.method() === 'POST') starts++;
  });

  await page.route(
    startPath,
    (route) =>
      route.fulfill({
        status: 429,
        headers: { 'retry-after': '10' },
        json: {
          error: {
            code: 'RATE_LIMIT',
            message: 'Synthetic throttle response',
            requestId: 'synthetic',
          },
        },
      }),
    { times: 1 },
  );
  await page.route('https://accounts.google.com/o/oauth2/v2/auth?*', async (route) => {
    const authorization = new URL(route.request().url());
    const state = authorization.searchParams.get('state');
    const challenge = authorization.searchParams.get('code_challenge');
    if (!state || !challenge) return route.abort();
    const callback = new URL('/api/auth/callback/google', origin);
    callback.searchParams.set('state', state);
    callback.searchParams.set('code', 'frontend.' + challenge);
    await route.fulfill({ status: 302, headers: { location: callback.href } });
  });

  await page.goto(origin + '/sign-in');
  await page.setViewportSize({ width: 320, height: 900 });
  await checkAccessibility(page);
  const google = page.getByRole('button', { name: 'Continue with Google' });
  await google.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Google sign-in was not completed');
  await expect(google).toBeEnabled();
  await expect(page).toHaveURL(origin + '/sign-in');
  expect(starts).toBe(1);

  await google.click();
  await expect(page).toHaveURL(origin + '/dashboard');
  expect(starts).toBe(2);
  const session = await page.request.get(origin + '/api/auth/get-session', {
    headers: { 'X-Mudra-CSRF': 'bootstrap' },
  });
  const { data } = await session.json();
  expect(data.user.email).toBe('browser-frontend-google@example.invalid');
  expect(data.user.emailVerified).toBe(true);
});
