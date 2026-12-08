import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=theme-presentation--specimens';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: theme and catalog presentation`, async ({ page }) => {
      await page.goto(`${route}&args=preset:${preset};density:${density}`);
      const outer = page.locator('.mudra-preview').first();
      await expect(outer).toHaveAttribute('data-theme', preset);
      const studio = page.getByRole('region', { name: 'Theme Studio' });
      await expect(studio.getByText('Theme validation passed.')).toBeVisible();
      await studio.getByRole('tab', { name: 'Form' }).click();
      await expect(studio.getByRole('textbox', { name: 'Document title' })).toBeVisible();
      await studio.getByRole('combobox', { name: 'Preview width' }).selectOption('mobile');
      await expect(studio.locator('.mudra-theme-preview')).toHaveAttribute('data-width', 'mobile');
      const catalog = page.getByRole('region', { name: 'Component catalog' });
      await catalog.getByRole('searchbox', { name: 'Search components' }).fill('Button');
      await catalog.getByRole('button', { name: 'Toggle disabled' }).click();
      await expect(catalog.getByRole('button', { name: 'Example action' })).toBeDisabled();
      const lightCard = page.getByRole('article', { name: 'Light theme' });
      await lightCard.getByRole('button', { name: 'Customize' }).click();
      await expect(page.getByRole('status', { name: 'Card action feedback' })).toHaveText(
        'Customize Light',
      );
      await catalog.getByRole('searchbox', { name: 'Search components' }).fill('Status indicator');
      await expect(catalog.getByRole('button', { name: 'CMP-17 Status indicator' })).toBeVisible();
      const results = await new AxeBuilder({ page })
        .include('.mudra-preview')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('invalid draft blocks save and preserves outer appearance', async ({ page }) => {
  await page.goto(route);
  const outer = page.locator('.mudra-preview').first();
  const studio = page.getByRole('region', { name: 'Theme Studio' });
  const primary = studio.getByRole('textbox', { name: 'Primary hex' });
  const before = await outer.evaluate((node) =>
    getComputedStyle(node).getPropertyValue('--primary'),
  );
  await primary.fill('#ABC');
  await expect(studio.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await expect(primary).toHaveValue('#ABC');
  await primary.fill('#000000');
  await expect(outer).toHaveAttribute('data-theme', 'Light');
  expect(await outer.evaluate((node) => getComputedStyle(node).getPropertyValue('--primary'))).toBe(
    before,
  );
  await studio.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(studio.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
});

test('theme patterns remain within 320px at 200 percent text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(route);
  await page.getByRole('heading', { name: 'Theme and showcase patterns' }).waitFor();
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  const outer = page.locator('.mudra-preview').first();
  expect(await outer.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
