import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=documents-patterns--specimens';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: document patterns and actions`, async ({ page }) => {
      await page.goto(`${route}&args=preset:${preset};density:${density}`);
      await expect(page.locator('.mudra-preview')).toHaveAttribute('data-theme', preset);
      const editor = page.getByRole('group', { name: 'Recipient 1' });
      await editor.getByRole('textbox', { name: 'Recipient name' }).fill('Taylor Example');
      await expect(editor.getByRole('textbox', { name: 'Recipient name' })).toHaveValue(
        'Taylor Example',
      );
      const role = editor.getByRole('combobox', { name: 'Role' });
      await role.click();
      await page.getByRole('option', { name: 'Viewer', exact: true }).click();
      await role.click();
      await expect(role).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByRole('option', { name: 'Viewer', exact: true })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      const openPopupScan = await new AxeBuilder({ page })
        .include('.mudra-preview')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(openPopupScan.violations).toEqual([]);
      await role.press('Escape');
      await expect(role).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByRole('listbox', { name: 'Role', exact: true })).toBeHidden();
      // Wait for the visible popup to finish closing, not just its ARIA state.
      await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
      await editor.getByRole('button', { name: 'Remove' }).press('Enter');
      await expect(page.getByRole('status')).toContainText('Removal requested');
      await page.getByRole('button', { name: 'Resend invitation' }).click();
      await expect(page.getByRole('status')).toHaveText('Resend requested.');
      const summary = page.getByRole('group', { name: 'Dashboard summary' });
      await expect(summary.getByRole('button')).toHaveCount(4);
      await summary.getByRole('button', { name: /Action required/i }).press('Enter');
      await expect(page.getByRole('status')).toHaveText('Filter requested: actionRequired');
      await summary.getByRole('button', { name: /Drafts/ }).click();
      await expect(page.getByRole('status')).toHaveText('Filter requested: drafts');
      const timeline = page.getByRole('list', { name: 'Activity timeline' });
      await expect(timeline.getByRole('listitem')).toHaveCount(3);
      await expect(timeline.getByRole('listitem').first()).toContainText('Alex signed');
      await expect(timeline.locator('time').first()).toHaveAttribute(
        'datetime',
        '2026-12-08T05:12:00Z',
      );
      await expect(timeline.getByRole('button')).toHaveCount(0);
      const results = await new AxeBuilder({ page })
        .include('.mudra-preview')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('document patterns reflow with enlarged text on narrow mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(route);
  await expect(page.getByRole('group', { name: 'Dashboard summary' })).toBeVisible();
  const scope = page.locator('.mudra-preview');
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
