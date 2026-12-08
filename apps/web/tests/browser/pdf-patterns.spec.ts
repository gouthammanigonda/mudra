import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=pdf-presentation--specimens';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: PDF presentation states`, async ({ page }) => {
      await page.goto(`${route}&args=preset:${preset};density:${density}`);
      await expect(page.locator('.mudra-preview')).toHaveAttribute('data-theme', preset);
      const palette = page.getByRole('group', { name: 'Field types' });
      await expect(palette.getByRole('button')).toHaveCount(8);
      await palette.getByRole('button', { name: 'Text', exact: true }).press('Enter');
      await expect(page.getByRole('textbox', { name: 'Placeholder' })).toBeVisible();
      await page.getByRole('textbox', { name: 'Placeholder' }).fill('Example');
      await expect(page.getByRole('textbox', { name: 'Placeholder' })).toHaveValue('Example');
      await palette.getByRole('button', { name: 'Radio', exact: true }).click();
      await expect(page.getByRole('combobox', { name: 'Radio group' })).toBeVisible();
      await page.getByRole('button', { name: 'Zoom in' }).click();
      await expect(page.getByText('125%', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Fit page width' }).click();
      await expect(page.getByText('100%', { exact: true })).toBeVisible();
      const toggle = page.getByRole('button', { name: 'Field properties', exact: true });
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await page.getByRole('tab', { name: 'Pages' }).click();
      await page.getByRole('button', { name: 'Page 2', exact: true }).click();
      await expect(page.getByRole('status')).toHaveText('Page requested: 2');
      await expect(page.getByText('Fields overlap', { exact: true })).toBeVisible();
      const results = await new AxeBuilder({ page })
        .include('.mudra-preview')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('fixed assignment colors are independent of the app theme', async ({ page }) => {
  await page.goto(route + '&args=preset:Light');
  const overlay = page.locator('.mudra-field-overlay[data-slot="1"]').first();
  await expect(overlay).toHaveCSS('background-color', 'rgb(234, 240, 255)');
  await page.goto(route + '&args=preset:Dark');
  await expect(overlay).toHaveCSS('background-color', 'rgb(234, 240, 255)');
});

test('presentation controls reflow at 320px and 200% text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(route);
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible();
  const scope = page.locator('.mudra-preview');
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
