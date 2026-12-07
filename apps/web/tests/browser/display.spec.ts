import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: card actions and status accessibility`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=display-cards-and-status--specimens&args=preset:${preset};density:${density}`,
      );
      await expect(page.locator('.mudra-scope')).toHaveAttribute('data-theme', preset);
      await expect(page.getByRole('region', { name: 'Document details' })).toBeVisible();
      const action = page.getByRole('button', {
        name: 'Action required: 2 View documents',
        exact: true,
      });
      await action.press('Enter');
      await expect(page.getByRole('status')).toHaveText('Selected: Action required');
      const drafts = page.getByRole('button', { name: 'Drafts: 5 View documents', exact: true });
      await drafts.press('Space');
      await expect(page.getByRole('status')).toHaveText('Selected: Drafts');
      const unavailableName = 'Unavailable summary: 0 View documents';
      const unavailable = page.getByRole('button', { name: unavailableName });
      await expect(unavailable).toBeDisabled();
      await expect(page.getByText('Finalization failed', { exact: true })).toBeVisible();
      await expect(page.getByText('Delivery failed', { exact: true })).toBeVisible();
      const results = await new AxeBuilder({ page })
        .include('.mudra-scope')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('cards and badges reflow at 320px and enlarged root text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/iframe.html?id=display-cards-and-status--specimens');
  const action = page.getByRole('button', { name: 'Action required: 2 View documents' });
  await expect(action).toBeVisible();
  const scope = page.locator('.mudra-scope');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
