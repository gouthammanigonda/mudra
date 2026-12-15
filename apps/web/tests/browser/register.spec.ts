import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('UI-002 validates confirmation and hands off a successful synthetic signup', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=identity-register--default');
  await expect(page.getByRole('heading', { name: 'Make it yours.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
  const submit = page.getByRole('button', { name: 'Create account' });
  const name = page.getByLabel('Full name');
  await submit.click();
  await expect(name).toBeFocused();
  await name.fill('Synthetic');
  await page.getByLabel('Email address').fill('new@example.invalid');
  const password = page.getByLabel(/^Password\b/);
  const confirm = page.getByLabel(/^Confirm password\b/);
  await password.fill('synthetic-password');
  await confirm.fill('mismatch');
  await submit.click();
  await expect(confirm).toHaveAttribute('aria-invalid', 'true');
  await confirm.fill('synthetic-password');
  await submit.click();
  await expect(page.getByText('Synthetic session refresh')).toBeVisible();
  await expect(password).toHaveValue('');
  await expect(confirm).toHaveValue('');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByText('Synthetic Google handoff')).toBeVisible();
});

test('UI-002 failure retains account fields, clears passwords and shows generic feedback', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=identity-register--failure');
  await page.getByLabel('Full name').fill('Synthetic');
  await page.getByLabel('Email address').fill('new@example.invalid');
  const password = page.getByLabel(/^Password\b/);
  const confirm = page.getByLabel(/^Confirm password\b/);
  await password.fill('synthetic-password');
  await confirm.fill('synthetic-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(
    page
      .getByText('Unable to create your account. Check your details or try again.', { exact: true })
      .first(),
  ).toBeAttached();
  await expect(page.getByLabel('Email address')).toHaveValue('new@example.invalid');
  await expect(password).toHaveValue('');
  await expect(confirm).toHaveValue('');
});

for (const width of [320, 1440]) {
  test(`UI-002 reflow and automated accessibility at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/iframe.html?id=identity-register--default');
    const scope = page.locator('.mudra-scope');
    await expect(page.getByRole('heading', { name: 'Make it yours.' })).toBeVisible();
    await expect(scope).toHaveAttribute('data-theme', 'Light');
    expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    const results = await new AxeBuilder({ page })
      .include('.mudra-scope')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });
}
