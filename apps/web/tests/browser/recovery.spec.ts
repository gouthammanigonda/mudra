import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('UI-003 resend acknowledges a request, not delivery or verification', async ({ page }) => {
  await page.goto('/iframe.html?id=identity-recovery--verify');
  await expect(page.getByText('alex@example.invalid')).toBeVisible();
  await page.getByRole('button', { name: 'Resend verification email' }).click();
  await expect(page.getByRole('status')).toHaveText('Verification email requested.');
  await expect(page.getByRole('link', { name: 'Continue to dashboard' })).toHaveCount(0);
});

test('UI-003 explicit confirmation and expired-link recovery remain distinct', async ({ page }) => {
  await page.goto('/iframe.html?id=identity-recovery--verify-link');
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Email verified.');
  await expect(page.getByRole('link', { name: 'Continue to sign in' })).toHaveAttribute(
    'href',
    '/sign-in',
  );
  await page.goto('/iframe.html?id=identity-recovery--verify-expired');
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Verification link unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resend verification email' })).toBeVisible();
});

test('UI-004 validates, acknowledges generically, clears stale acknowledgement on edit', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=identity-recovery--forgot');
  const email = page.getByLabel('Email address');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await email.fill('synthetic@example.invalid');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'If an eligible account exists, we will send password reset instructions.',
  );
  await email.fill('another@example.invalid');
  await expect(page.getByRole('status')).toHaveText('');
  await expect(page.getByRole('button', { name: 'Send reset link' })).toBeVisible();
  await page.goto('/iframe.html?id=identity-recovery--forgot-failure');
  await page.getByLabel('Email address').fill('synthetic@example.invalid');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(
    page.getByText('Too many requests. Wait before trying again.').first(),
  ).toBeAttached();
  await expect(page.getByRole('status')).toHaveText('');
});

test('UI-005 checks mismatch, consumes link once and distinguishes unavailable link', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=identity-recovery--reset');
  const password = page.getByLabel(/^New password\b/);
  const confirm = page.getByLabel(/^Confirm password\b/);
  await password.fill('synthetic-password');
  await confirm.fill('wrong-confirmation');
  await page.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(confirm).toBeFocused();
  await expect(confirm).toHaveAttribute('aria-invalid', 'true');
  await confirm.fill('synthetic-password');
  await page.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Password reset.');
  await expect(password).toHaveCount(0);
  await page.goto('/iframe.html?id=identity-recovery--reset-unavailable');
  await expect(page.getByRole('button', { name: 'Reset password', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Request a new link' })).toHaveAttribute(
    'href',
    '/forgot-password',
  );
  await page.goto('/iframe.html?id=identity-recovery--reset-expired');
  await page.getByLabel(/^New password\b/).fill('synthetic-password');
  await page.getByLabel(/^Confirm password\b/).fill('synthetic-password');
  await page.getByRole('button', { name: 'Reset password', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Request a new link' })).toBeVisible();
  await expect(page.getByRole('status')).not.toHaveText('Password reset.');
});

for (const screen of ['verify', 'forgot', 'reset']) {
  for (const width of [320, 1440]) {
    test('recovery ' + screen + ' reflow and accessibility at ' + width, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/iframe.html?id=identity-recovery--' + screen);
      const scope = page.locator('.mudra-scope');
      await expect(scope).toBeVisible();
      await expect(scope).toHaveAttribute('data-theme', 'Light');
      expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      const results = await new AxeBuilder({ page })
        .include('.mudra-scope')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}
