import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: field semantics, editing and accessibility`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=forms-text-fields--specimens&args=preset:${preset};density:${density}`,
      );
      await expect(page.locator('.mudra-scope')).toHaveAttribute('data-theme', preset);
      const title = page.getByRole('textbox', { name: 'Document title', exact: true });
      await expect(title).toHaveAttribute('required', '');
      await title.fill('Service agreement');
      await expect(title).toHaveValue('Service agreement');
      await expect(title).toHaveCSS(
        'min-height',
        density === 'Compact' ? '32px' : density === 'Default' ? '40px' : '48px',
      );
      const email = page.getByRole('textbox', { name: 'Email', exact: true });
      await expect(email).toHaveAttribute('aria-invalid', 'true');
      await expect(email).toHaveAccessibleDescription('Enter a valid email address.');
      const results = await new AxeBuilder({ page })
        .include('.mudra-scope')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
      await email.fill('sample@example.com');
      await expect(email).not.toHaveAttribute('aria-invalid');
      const password = page.getByLabel('Password', { exact: true });
      await password.fill('Synthetic only');
      await expect(password).toHaveAttribute('type', 'password');
      await page.getByRole('button', { name: 'Show password' }).press('Enter');
      await expect(password).toHaveAttribute('type', 'text');
      await page.getByRole('button', { name: 'Hide password' }).press('Enter');
      await expect(password).toHaveAttribute('type', 'password');
      await expect(page.getByLabel('Read-only title')).toHaveAttribute('readonly', '');
      await expect(page.getByLabel('Unavailable input')).toBeDisabled();
      const message = page.getByRole('textbox', { name: 'Message', exact: true });
      await message.fill('Hello');
      await expect(message).toHaveAccessibleDescription(
        'Optional message for a recipient. 5 / 1000',
      );
      await expect(message).toHaveAttribute('maxlength', '1000');
    });
  }
}

test('text fields reflow at 320px and 200% root text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/iframe.html?id=forms-text-fields--specimens');
  const title = page.getByRole('textbox', { name: 'Document title', exact: true });
  await expect(title).toBeVisible();
  await expect(title).toHaveCSS('min-height', '44px');
  await expect(title).toHaveCSS('font-size', '16px');
  const scope = page.locator('.mudra-scope');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
