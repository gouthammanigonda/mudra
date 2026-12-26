import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: navigation interaction and accessibility`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=navigation-primitives--specimens&args=preset:${preset};density:${density}`,
      );
      await expect(page.locator('.mudra-scope')).toHaveAttribute('data-theme', preset);
      const profile = page.getByRole('tab', { name: 'Profile' });
      const appearance = page.getByRole('tab', { name: 'Appearance' });
      await profile.press('ArrowRight');
      await expect(appearance).toBeFocused();
      await expect(appearance).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tabpanel')).toHaveText('Appearance settings');
      await appearance.press('ArrowRight');
      await expect(profile).toBeFocused();
      await expect(profile).toHaveAttribute('aria-selected', 'true');
      await expect(profile).toHaveClass(/ant-tabs-tab-btn/);
      await expect(page.getByRole('tab', { name: 'Unavailable tab' })).toBeDisabled();
      const group = page.getByRole('group', { name: 'Document scope' });
      await group.getByRole('radio', { name: 'All', exact: true }).press('ArrowRight');
      await expect(group.getByRole('radio', { name: 'Owned' })).toBeChecked();
      const navigation = page.getByRole('navigation', { name: 'Workspace' });
      const documents = navigation.getByRole('link', { name: 'Documents' });
      await expect(documents).toHaveAttribute('href', '#documents');
      await expect(documents).toHaveClass(/ant-btn-variant-filled/);
      await expect(navigation.getByRole('link', { name: 'Dashboard' })).toHaveClass(
        /ant-btn-variant-text/,
      );
      await page.getByRole('button', { name: 'Collapse sidebar' }).click();
      await expect(navigation).toHaveAttribute('data-collapsed', 'true');
      await expect(navigation.getByRole('link', { name: 'Documents' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await documents.press('Enter');
      await expect(page).toHaveURL(/#documents$/);
      const steps = page.getByRole('navigation', { name: 'Preparation steps' });
      await expect(steps.locator('[aria-current="step"]')).toContainText('Prepare');
      await expect(steps.getByRole('button', { name: /Send/ })).toHaveCount(0);
      await expect(steps.locator('.ant-steps')).toBeVisible();
      await steps.getByRole('button', { name: /Upload/ }).press('Enter');
      await expect(page.getByRole('status')).toHaveText('Requested step: upload');
      const results = await new AxeBuilder({ page })
        .include('.mudra-scope')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('navigation wraps at narrow viewport and enlarged text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/iframe.html?id=navigation-primitives--specimens');
  const profile = page.getByRole('tab', { name: 'Profile' });
  await expect(profile).toBeVisible();
  await expect(profile).toHaveCSS('min-height', '44px');
  const scope = page.locator('.mudra-scope');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
