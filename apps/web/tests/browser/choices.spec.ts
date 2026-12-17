import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: choice controls and accessibility`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=forms-choice-controls--specimens&args=preset:${preset};density:${density}`,
      );
      await expect(page.locator('.mudra-scope')).toHaveAttribute('data-theme', preset);
      const select = page.getByRole('combobox', { name: 'Recipient role' });
      await expect(select).toHaveAttribute('aria-invalid', 'true');
      await expect(select).toHaveAccessibleDescription('Choose a recipient role.');
      await select.click();
      const listbox = page.getByRole('listbox', { name: 'Recipient role' });
      await expect(listbox).toBeVisible();
      const unavailable = listbox.getByRole('option', { name: 'Unavailable', exact: true });
      await expect(unavailable).toBeDisabled();
      await page.getByRole('option', { name: 'Viewer', exact: true }).click();
      await select.click();
      await expect(page.getByRole('option', { name: 'Viewer', exact: true })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await select.press('Escape');
      await expect(listbox).toBeHidden();
      await expect(select).not.toHaveAttribute('aria-invalid');
      const checkbox = page.getByRole('checkbox', { name: 'Required field', exact: true });
      await checkbox.press('Space');
      await expect(checkbox).toBeChecked();
      const aggregate = page.getByRole('checkbox', { name: 'Select all recipients' });
      await expect(aggregate).toHaveJSProperty('indeterminate', true);
      await aggregate.press('Space');
      await expect(aggregate).toBeChecked();
      await expect(aggregate).toHaveJSProperty('indeterminate', false);
      const group = page.getByRole('group', { name: 'Role preference' });
      await group.getByRole('radio', { name: 'Signer', exact: true }).press('ArrowRight');
      await expect(group.getByRole('radio', { name: 'Viewer', exact: true })).toBeChecked();
      await group.getByRole('button', { name: 'Clear selection' }).click();
      await expect(group.getByRole('radio', { name: 'Viewer', exact: true })).not.toBeChecked();
      const toggle = page.getByRole('switch', { name: 'Show hints' });
      await toggle.press('Space');
      await expect(toggle).toBeChecked();
      await expect(page.getByRole('switch', { name: 'Unavailable setting' })).toBeDisabled();
      await expect(page.getByRole('checkbox', { name: 'Unavailable checkbox' })).toBeDisabled();
      await expect(page.getByRole('combobox', { name: 'Unavailable select' })).toBeDisabled();
      const results = await new AxeBuilder({ page })
        .include('.mudra-scope')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('mobile choice labels provide touch targets and reflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/iframe.html?id=forms-choice-controls--specimens');
  const checkbox = page.getByRole('checkbox', { name: 'Required field', exact: true });
  await expect(checkbox).toBeVisible();
  const label = page.locator('label.mudra-choice').filter({ has: checkbox });
  await expect(label).toHaveCSS('min-height', '44px');
  const scope = page.locator('.mudra-scope');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
