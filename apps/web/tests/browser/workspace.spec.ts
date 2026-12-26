import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: responsive shell, account and filters`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(
        `/iframe.html?id=navigation-workspace-shell--specimens&args=preset:${preset};density:${density}`,
      );
      const shell = page.locator('.mudra-workspace-body');
      await expect(shell).toHaveAttribute('data-layout', 'expanded');
      const expandedResults = await new AxeBuilder({ page })
        .include('.mudra-workspace-sidebar')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(expandedResults.violations).toEqual([]);
      await page.getByRole('button', { name: 'Collapse sidebar' }).click();
      await expect(shell).toHaveAttribute('data-layout', 'collapsed');
      await expect(page.getByRole('link', { name: 'Documents' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      const account = page.getByRole('button', { name: 'Account menu AM' });
      await account.press('Enter');
      await expect(account.locator('.ant-avatar')).toBeVisible();
      await page.getByRole('menuitem', { name: 'Appearance', exact: true }).press('Enter');
      await expect(page.getByRole('status')).toHaveText('Account action: Appearance');
      await expect(account).toBeFocused();
      await page.getByRole('combobox', { name: 'Status' }).click();
      await page.getByRole('option', { name: 'Draft', exact: true }).click();
      await page.setViewportSize({ width: 320, height: 900 });
      await expect(shell).toHaveAttribute('data-layout', 'mobile');
      await expect(page.getByRole('navigation', { name: 'Workspace' })).toHaveCount(0);
      const navigation = page.getByRole('button', { name: 'Open navigation' });
      await navigation.click();
      const drawer = page.getByRole('dialog', { name: 'Workspace navigation' });
      await expect(drawer.getByRole('link', { name: 'Documents' })).toBeVisible();
      await drawer.getByRole('link', { name: 'Documents' }).click();
      await expect(drawer).not.toBeVisible();
      await expect(navigation).toBeFocused();
      const filters = page.getByRole('button', { name: 'Filters', exact: true });
      await filters.click();
      const filterDrawer = page.getByRole('dialog', { name: 'Filters', exact: true });
      const status = filterDrawer.getByRole('combobox', { name: 'Status' });
      await status.click();
      await expect(page.getByRole('option', { name: 'Draft', exact: true })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await status.press('Escape');
      await filterDrawer.getByRole('button', { name: 'Clear filters' }).click();
      await status.click();
      await expect(page.getByRole('option', { name: 'All statuses', exact: true })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await status.press('Escape');
      await filterDrawer.getByRole('button', { name: 'Done' }).click();
      await expect(filterDrawer).not.toBeVisible();
      await expect(filters).toBeFocused();
      const scope = page.locator('.mudra-preview');
      expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      const results = await new AxeBuilder({ page })
        .include('.mudra-preview')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('tablet starts compact and mobile reflows at enlarged text', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto('/iframe.html?id=navigation-workspace-shell--specimens');
  await expect(page.locator('.mudra-workspace-body')).toHaveAttribute('data-layout', 'collapsed');
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(page.locator('.mudra-workspace-body')).toHaveAttribute('data-layout', 'mobile');
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  const scope = page.locator('.mudra-preview');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
