import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: feedback and recovery states`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=feedback-states--specimens&args=preset:${preset};density:${density}`,
      );
      const scope = page.locator('.mudra-scope');
      await expect(scope).toHaveAttribute('data-theme', preset);
      await page.getByRole('button', { name: 'Show saved toast' }).press('Enter');
      await expect(scope.locator('.mudra-visually-hidden[role="status"]')).toHaveText(
        'Saved toast. Draft saved.',
      );
      await page.getByRole('button', { name: 'Dismiss Saved toast' }).press('Enter');
      await expect(scope.locator('.mudra-toast')).toHaveCount(0);
      await page.getByRole('button', { name: 'Show error toast' }).click();
      await expect(scope.getByRole('alert')).toHaveText('Error toast. Could not save.');
      await expect(scope.locator('.mudra-visually-hidden[role="status"]')).toHaveText('');
      await expect(page.getByRole('button', { name: 'Saving...' })).toBeDisabled();
      await expect(
        page.getByRole('region', { name: 'Link expired' }).getByRole('button'),
      ).toHaveCount(0);
      await page.getByRole('button', { name: 'Retry', exact: true }).click();
      await expect(page.getByText('Retry requested.')).toBeVisible();
      const results = await new AxeBuilder({ page })
        .include('.mudra-scope')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('feedback reflows and removes skeleton animation with reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/iframe.html?id=feedback-states--specimens');
  await expect(page.getByRole('heading', { name: 'Feedback and states' })).toBeVisible();
  await expect(page.locator('.ant-skeleton-paragraph > li').first()).toHaveCSS(
    'animation-name',
    'none',
  );
  const scope = page.locator('.mudra-scope');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
