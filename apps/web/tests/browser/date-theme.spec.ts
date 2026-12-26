import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: date, range and hex controls`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=forms-date-and-theme--specimens&args=preset:${preset};density:${density}`,
      );
      await expect(page.locator('.mudra-scope')).toHaveAttribute('data-theme', preset);
      const date = page.getByLabel('Signing date', { exact: true });
      await date.fill('29/02/2028');
      await date.press('Enter');
      await expect(date).toHaveValue('29/02/2028');
      await expect(date).toHaveAccessibleDescription('Date: 29/02/2028');
      await expect(page.getByRole('button', { name: 'Clear unavailable date' })).toBeDisabled();
      await page.getByRole('button', { name: 'Clear signing date' }).click();
      await expect(date).toHaveValue('');
      await expect(page.getByLabel('Unavailable date', { exact: true })).toBeDisabled();
      const radius = page.getByRole('slider', { name: 'Radius' });
      await radius.press('ArrowRight');
      await expect(radius).toHaveAttribute('aria-valuenow', '10');
      await radius.press('End');
      await expect(radius).toHaveAttribute('aria-valuenow', '16');
      const picker = page.getByRole('button', { name: /^Primary color #/ });
      const hex = page.getByRole('textbox', { name: 'Primary color hex' });
      await hex.fill('#12');
      await expect(hex).toHaveAttribute('aria-invalid', 'true');
      await expect(picker).toHaveText('#a34630');
      await hex.fill('#123456');
      await expect(picker).toHaveText('#123456');
      await expect(hex).not.toHaveAttribute('aria-invalid');
      // Audit a settled, open calendar as well as the resting controls.
      await date.click();
      const month = page.locator('.ant-picker-dropdown:visible .ant-picker-month-btn');
      const year = page.locator('.ant-picker-dropdown:visible .ant-picker-year-btn');
      await expect(month).toHaveAccessibleName(/Choose a month/);
      await expect(year).toHaveAccessibleName(/Choose a year/);
      await expect(month).toHaveAccessibleName(
        (await month.innerText()).trim() + ' — Choose a month',
      );
      await expect(year).toHaveAccessibleName((await year.innerText()).trim() + ' — Choose a year');
      await expect
        .poll(() =>
          month.evaluate((node) => {
            for (let element: Element | null = node; element; element = element.parentElement) {
              if (element.getAnimations().some((animation) => animation.playState === 'running')) {
                return false;
              }
              if (getComputedStyle(element).opacity !== '1') return false;
            }
            return true;
          }),
        )
        .toBe(true);
      const results = await new AxeBuilder({ page })
        .include('.mudra-scope')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('date and theme controls reflow at narrow viewport and enlarged text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/iframe.html?id=forms-date-and-theme--specimens');
  const date = page.getByLabel('Signing date', { exact: true });
  await expect(date).toBeVisible();
  const dateControl = page.locator('.mudra-field-control').filter({ has: date });
  await expect(dateControl).toHaveCSS('min-height', '44px');
  const scope = page.locator('.mudra-scope');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
