import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=pdf-signing-presentation--specimens';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: signing presentation states`, async ({ page }) => {
      await page.goto(`${route}&args=preset:${preset};density:${density}`);
      await expect(page.locator('.mudra-preview')).toHaveAttribute('data-theme', preset);
      const navigator = page.getByRole('region', { name: 'Signing field navigator' });
      await expect(navigator.getByRole('progressbar')).toHaveAttribute('value', '1');
      await expect(navigator.getByRole('progressbar')).toHaveAttribute('max', '2');
      const name = navigator.getByRole('button', { name: /Name · Page 1/ });
      await expect(name).toHaveClass(/ant-btn-variant-filled/);
      await expect(name).toHaveAttribute('aria-current', 'true');
      await name.press('Enter');
      await expect(page.getByRole('status')).toHaveText('Field requested: name');
      await navigator.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(page.getByRole('status')).toHaveText('Field requested: text');
      await expect(name).toHaveClass(/ant-btn-variant-outlined/);
      await expect(navigator.getByRole('button', { name: /Text · Page 1/ })).toHaveAttribute(
        'aria-current',
        'true',
      );
      await navigator.getByRole('button', { name: 'Next required' }).click();
      await expect(page.getByRole('status')).toHaveText('Field requested: sign');
      const mark = page.getByRole('region', { name: 'Create signature' });
      const apply = mark.getByRole('button', { name: 'Apply to this field' });
      await expect(apply).toBeDisabled();
      await mark.getByRole('textbox', { name: 'Mark text' }).fill('Example');
      await expect(apply).toBeEnabled();
      await apply.click();
      await expect(page.getByRole('status')).toHaveText('Apply requested');
      await mark.getByRole('tab', { name: 'Upload' }).click();
      await expect(mark.getByRole('button', { name: 'Choose mark image' })).toBeVisible();
      await expect(mark.getByRole('radio', { name: 'Blue' })).toHaveCount(0);
      await expect(apply).toBeDisabled();
      await mark.getByRole('tab', { name: 'Type' }).click();
      await expect(page.getByRole('button', { name: 'Finish signing' }).first()).toBeDisabled();
      await page.getByRole('button', { name: 'Finish signing' }).last().click();
      await expect(page.getByRole('status')).toHaveText('Finish requested');
      const results = await new AxeBuilder({ page })
        .include('.mudra-preview')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('mobile navigator sheet and controls remain available at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(route);
  await page.getByRole('button', { name: 'Your fields' }).click();
  const dialog = page.getByRole('dialog', { name: 'Your fields' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: /Signature/ }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Field requested: sign');
  const scope = page.locator('.mudra-preview');
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
