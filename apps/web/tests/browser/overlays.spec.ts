import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: scoped overlays and keyboard behavior`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=overlays-scoped-controls--specimens&args=preset:${preset};density:${density}`,
      );
      const preview = page.locator('.mudra-preview');
      await expect(preview).toHaveAttribute('data-theme', preset);
      const menu = preview.getByRole('button', { name: 'More actions' });
      await menu.press('Enter');
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      const popup = preview.getByRole('menu');
      await expect(popup).toBeVisible();
      await expect(menu).toHaveAttribute('aria-haspopup', 'menu');
      await expect(popup.getByRole('menuitem', { name: 'Archive', exact: true })).toBeDisabled();
      await popup.getByRole('menuitem', { name: 'Rename', exact: true }).press('Enter');
      await expect(preview.getByRole('status')).toHaveText('Selected: Rename');
      await expect(menu).toBeFocused();
      await menu.press('Enter');
      await menu.press('Escape');
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      const info = preview.getByRole('button', { name: 'Document information' });
      await info.click();
      await expect(
        preview.getByText('Final PDF availability depends on completion.'),
      ).toBeVisible();
      await expect(preview.locator('.ant-popover')).toBeVisible();
      await info.press('Escape');
      await expect(info).toHaveAttribute('aria-expanded', 'false');
      await expect(preview.locator('.ant-popover')).not.toBeVisible();
      const help = preview.getByRole('button', { name: 'Help', exact: true });
      await help.focus();
      await expect(help).toHaveAccessibleDescription(
        'The final PDF is available after completion.',
      );
      const tooltip = preview.getByRole('tooltip', {
        name: 'The final PDF is available after completion.',
        exact: true,
      });
      await expect(tooltip).toBeVisible();
      await help.press('Escape');
      await expect(tooltip).not.toBeVisible();
      await expect(help).toBeFocused();
      await expect(help).toHaveAccessibleDescription(
        'The final PDF is available after completion.',
      );
      // A fresh focus can reopen help, but Escape must dismiss it again.
      await info.focus();
      await help.focus();
      await expect(tooltip).toBeVisible();
      await help.press('Escape');
      await expect(tooltip).not.toBeVisible();

      const trigger = preview.getByRole('button', { name: 'Open confirmation' });
      await trigger.click();
      const dialog = preview.getByRole('dialog', { name: 'Confirm action' });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel action' }).focus();
      for (let index = 0; index < 4; index += 1) {
        await page.keyboard.press('Tab');
        expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
      }
      // Contrast must be measured after opening motion, not during alpha compositing.
      await expect
        .poll(() =>
          dialog.evaluate((node) => {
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
        .include('.mudra-preview')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
      await expect(trigger).toBeFocused();

      const sheetTrigger = preview.getByRole('button', { name: 'Open details sheet' });
      await sheetTrigger.click();
      const sheet = preview.getByRole('dialog', { name: 'Document details' });
      await expect(sheet).toBeVisible();
      await sheet.getByRole('button', { name: 'Done' }).click();
      await expect(sheet).not.toBeVisible();
      await expect(sheetTrigger).toBeFocused();
      await expect(page.locator('.mudra-app-scope')).toHaveAttribute('data-theme', 'Light');
    });
  }
}

test('sheet stays within viewport at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/iframe.html?id=overlays-scoped-controls--specimens');
  await page.getByRole('button', { name: 'Open details sheet' }).click();
  const sheet = page.getByRole('dialog', { name: 'Document details' });
  await expect(sheet).toBeVisible();
  const bounds = await sheet.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.width).toBeLessThanOrEqual(320);
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(sheet).not.toBeVisible();
});
