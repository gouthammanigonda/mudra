import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('UI-001 presents the approved sign-in controls and synthetic session handoff', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=identity-sign-in--default');
  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
  const email = page.getByLabel('Email address');
  const password = page.getByLabel(/^Password\b/);
  await expect(page.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
    'href',
    '/forgot-password',
  );
  await expect(page.getByRole('link', { name: 'Create account' })).toHaveAttribute(
    'href',
    '/register',
  );
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await email.fill('synthetic@example.invalid');
  await password.fill('synthetic only');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Synthetic session refresh')).toBeVisible();
  await expect(password).toHaveValue('');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByText('Synthetic Google handoff')).toBeVisible();
});

test('UI-001 failure preserves email and discards password', async ({ page }) => {
  await page.goto('/iframe.html?id=identity-sign-in--failure');
  const email = page.getByLabel('Email address');
  const password = page.getByLabel(/^Password\b/);
  await email.fill('synthetic@example.invalid');
  await password.fill('synthetic only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(
    page
      .getByText('Unable to sign in. Check your email and password, or try again.', { exact: true })
      .first(),
  ).toBeAttached();
  await expect(email).toHaveValue('synthetic@example.invalid');
  await expect(password).toHaveValue('');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(
    page
      .getByText('Google sign-in was not completed. Try again or use email.', { exact: true })
      .first(),
  ).toBeAttached();
});

for (const width of [320, 1440]) {
  test(`UI-001 reflow and automated accessibility at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/iframe.html?id=identity-sign-in--default');
    const scope = page.locator('.mudra-scope');
    await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
    await expect(scope).toHaveAttribute('data-theme', 'Light');
    expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    const results = await new AxeBuilder({ page })
      .include('.mudra-scope')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
}

test('UI-001 rejects competing requests while a sign-in is pending', async ({ page }) => {
  await page.goto('/iframe.html?id=identity-sign-in--pending');
  const email = page.getByLabel('Email address');
  const password = page.getByLabel(/^Password\b/);
  await email.fill('synthetic@example.invalid');
  await password.fill('synthetic only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Signing in…' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeDisabled();
  await expect(email).toBeDisabled();
  await expect(password).toHaveValue('');
  // Also exercise the synchronous guard, not only the disabled buttons.
  await page.locator('form').evaluate((form) => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await expect(page.getByText('Requests: 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Resolve synthetic request' }).click();
  await expect(page.getByText('Synthetic session refresh')).toBeAttached();
  await expect(email).toBeEnabled();
});
