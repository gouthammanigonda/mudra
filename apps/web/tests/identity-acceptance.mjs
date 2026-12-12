import assert from 'node:assert/strict';
import { log } from 'node:console';
import { createHash, X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { env } from 'node:process';
import { chromium, expect } from '@playwright/test';

const origin = 'https://127.0.0.1:' + env.PORT;
const certificate = new X509Certificate(await readFile(env.MUDRA_TEST_TLS_CERT));
const publicKey = certificate.publicKey.export({ type: 'spki', format: 'der' });
const certificatePin = createHash('sha256').update(publicKey).digest('base64');
const browser = await chromium.launch({
  args: ['--ignore-certificate-errors-spki-list=' + certificatePin],
});

try {
  const page = await browser.newPage();
  await page.goto(origin + '/sign-in');
  const email = page.getByLabel('Email address');
  const password = page.getByLabel(/^Password\b/);
  const submit = page.getByRole('button', { name: 'Sign in', exact: true });

  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Google sign-in was not completed. Try again or use email.',
  );

  // This disposable, unverified account was seeded by the runner's HTTP smoke check.
  await email.fill('local-runner@example.invalid');
  await password.fill('Incorrect-synthetic-password-123');
  await submit.click();
  await expect(page.getByRole('alert')).toHaveText(
    'Unable to sign in. Check your email and password, or try again.',
  );
  await expect(email).toHaveValue('local-runner@example.invalid');
  await expect(password).toHaveValue('');

  await password.fill('Synthetic-local-password-123');
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() === origin + '/api/auth/sign-in/email' &&
        response.request().method() === 'POST',
    ),
    submit.click(),
  ]);
  assert.equal(response.status(), 200);
  await expect(page).toHaveURL(origin + '/verify-email');
  await expect(page.getByRole('heading', { name: 'Email verification required' })).toBeVisible();

  const cookies = await page.context().cookies(origin);
  assert(
    cookies.some(
      (cookie) =>
        cookie.name === '__Secure-better-auth.session_token' && cookie.secure && cookie.httpOnly,
    ),
    'The browser retained a Secure, HttpOnly account session cookie.',
  );
  await page.goto(origin + '/dashboard');
  await expect(page).toHaveURL(origin + '/verify-email');
  await expect(page.getByRole('heading', { name: 'Email verification required' })).toBeVisible();
  log('UI-001 browser sign-in and account guard passed over same-origin HTTPS.');

  const registration = await browser.newPage();
  await registration.goto(origin + '/register');
  await registration.getByLabel('Full name').fill('Registration Fixture');
  await registration.getByLabel('Email address').fill('local-registration@example.invalid');
  await registration.getByLabel(/^Password\b/).fill('Synthetic-registration-password-123');
  await registration.getByLabel(/^Confirm password\b/).fill('Synthetic-registration-password-123');
  const [signup] = await Promise.all([
    registration.waitForResponse(
      (response) =>
        response.url() === origin + '/api/auth/sign-up/email' &&
        response.request().method() === 'POST',
    ),
    registration.getByRole('button', { name: 'Create account' }).click(),
  ]);
  assert.equal(signup.status(), 200);
  await expect(registration).toHaveURL(origin + '/verify-email');
  await expect(
    registration.getByRole('heading', { name: 'Email verification required' }),
  ).toBeVisible();
  await registration.goto(origin + '/dashboard');
  await expect(registration).toHaveURL(origin + '/verify-email');
  log('UI-002 browser registration and unverified account guard passed over same-origin HTTPS.');
} finally {
  await browser.close();
}
