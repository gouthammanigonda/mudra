import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const presets = ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow'];
const densities = ['Compact', 'Default', 'Comfortable'];

for (const preset of presets) {
  for (const density of densities) {
    test(`${preset} / ${density}: rendered controls and WCAG scan`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=core-foundations--specimens&args=preset:${preset};density:${density}`,
      );
      const scope = page.locator('.mudra-scope');
      await expect(scope).toHaveAttribute('data-theme', preset);
      const heading = page.getByRole('heading', { name: 'Mudra core components', level: 1 });
      await expect(heading).toBeVisible();
      await expect(heading).toHaveClass(/ant-typography/);
      const button = page.getByRole('button', { name: 'Continue', exact: true });
      const expectedHeight = density === 'Compact' ? 32 : density === 'Default' ? 40 : 48;
      await expect(button).toHaveClass(/ant-btn/);
      await expect(button).toHaveCSS('min-height', `${expectedHeight}px`);
      await button.focus();
      await expect(button).toBeFocused();
      await button.press('Enter');
      await expect(page.getByRole('status')).toHaveText('Activations: 1');
      await expect(page.getByRole('button', { name: 'Unavailable', exact: true })).toBeDisabled();
      await expect(page.getByRole('button', { name: 'Sending...' })).toBeDisabled();
      await expect(page.getByRole('link', { name: 'Unavailable link' })).not.toHaveAttribute(
        'href',
      );
      const results = await new AxeBuilder({ page })
        .include('.mudra-scope')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('320px reflow, larger root text, touch targets, reduced motion and actual font faces', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/iframe.html?id=core-foundations--specimens');
  await expect(page.getByRole('heading', { name: 'Mudra core components' })).toBeVisible();
  const loaded = await page.evaluate(async () => {
    const faces = await Promise.all([
      document.fonts.load('400 16px Inter'),
      document.fonts.load('500 16px Inter'),
      document.fonts.load('600 16px Inter'),
      document.fonts.load('700 16px Inter'),
      document.fonts.load('400 16px "Archivo Black"'),
    ]);
    return faces.map(
      (group) => group.length > 0 && group.every((face) => face.status === 'loaded'),
    );
  });
  expect(loaded).toEqual([true, true, true, true, true]);
  const small = page.getByRole('button', { name: 'Small', exact: true });
  await expect(small).toHaveCSS('min-height', '44px');
  const loading = page.getByRole('button', { name: 'Sending...' });
  await expect(loading).toHaveClass(/ant-btn-loading/);
  await expect(loading).toBeDisabled();
  const loadingIcon = loading.locator('.ant-btn-loading-icon');
  await expect(loadingIcon).toBeVisible();
  expect(
    await loadingIcon.evaluate((node) =>
      [node, ...node.querySelectorAll('*')].every(
        (element) => getComputedStyle(element).animationName === 'none',
      ),
    ),
  ).toBe(true);
  const noOverflow = () =>
    page.locator('.mudra-scope').evaluate((node) => node.scrollWidth <= node.clientWidth);
  expect(await noOverflow()).toBe(true);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await noOverflow()).toBe(true);
});

test('nested preview popup and dialog stay inside Dark scope, outer application remains Light', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/iframe.html?id=core-portal-isolation--nested');
  const outer = page.locator('.mudra-app-scope');
  const preview = page.locator('.mudra-preview');
  await expect(outer).toHaveAttribute('data-theme', 'Light');
  await expect(preview).toHaveAttribute('data-theme', 'Dark');
  const original = await page.getByRole('button', { name: 'Outer action' }).evaluate((node) => {
    return getComputedStyle(node).backgroundColor;
  });
  await test.step('Open and choose the preview option with keyboard and pointer', async () => {
    const combobox = preview.getByRole('combobox', { name: 'Preview selection' });
    await combobox.focus();
    await expect(combobox).toBeFocused();
    await combobox.press('ArrowDown');
    const dropdown = preview.locator('.ant-select-dropdown');
    await expect(dropdown).toBeVisible();
    const option = dropdown.getByRole('option', { name: 'Sample choice', exact: true });
    await expect(option).toBeVisible();
    await option.click();
    await expect(dropdown).not.toBeVisible();
  });
  await test.step('Open and dismiss the preview dialog', async () => {
    await preview.getByRole('button', { name: 'Open preview dialog' }).click();
    const dialog = preview.getByRole('dialog', { name: 'Preview dialog' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  });
  await expect(page.getByRole('button', { name: 'Outer action' })).toHaveCSS(
    'background-color',
    original,
  );
});
