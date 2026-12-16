import { expect, test } from '@playwright/test';
const route = '/iframe.html?id=screens-ui-024-developer-showcase--catalog';

test('showcase exposes all 36 families and shared interactive examples without changing the outer theme', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const results = catalog.getByRole('group', { name: 'Matching components' });
  await expect(results.getByRole('button')).toHaveCount(36);
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(page.locator('.mudra-app-scope').first()).toHaveAttribute('data-theme', 'Light');
  await expect(page.locator('.mudra-preview').first()).toHaveAttribute('data-theme', 'Dark');
  await page.getByRole('combobox', { name: 'Preview density' }).selectOption('Compact');
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  await search.fill('CMP-03');
  await catalog.getByRole('combobox', { name: 'Button state' }).selectOption('Disabled');
  await expect(catalog.getByRole('button', { name: 'Example action' })).toBeDisabled();
  await search.fill('CMP-25');
  await expect(catalog.locator('[data-family="CMP-25"]')).toBeVisible();
  await expect(catalog.getByText('CMP-25 Recipients', { exact: true })).toBeVisible();
  await search.fill('CMP-32');
  await expect(catalog.locator('[data-family="CMP-32"]')).toBeVisible();
  await expect(catalog.getByRole('tab', { name: 'Draw' })).toBeVisible();
  await search.fill('CMP-35');
  await expect(catalog.getByRole('region', { name: 'Theme Studio' })).toBeVisible();
  await search.fill('no matching family');
  await expect(catalog.getByText('No matching components.')).toBeVisible();
});
test('showcase filters categories at narrow width and retains token documentation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  await catalog.getByRole('combobox', { name: 'Category' }).selectOption('Actions');
  await expect(
    catalog.getByRole('group', { name: 'Matching components' }).getByRole('button'),
  ).toHaveCount(2);
  await catalog.getByRole('button', { name: 'CMP-03 Button' }).click();
  await expect(catalog.getByText('Accessibility example:', { exact: false })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Theme tokens' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('canonical core specimens remain interactive and isolated from account actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(route);
  const core = page.getByRole('region', { name: 'Core specimens' });
  await expect(page.getByRole('heading', { name: 'Mudra / Imprint' })).toBeVisible();
  await core.getByLabel('Text input').fill('Example title');
  await core.getByRole('combobox', { name: 'Select', exact: true }).selectOption('Option 2');
  await core.getByRole('button', { name: 'Destructive' }).click();
  await expect(core.getByRole('status')).toHaveText(
    'Destructive example activated; nothing was deleted',
  );
  await expect(core.getByLabel('Text input')).toHaveValue('Example title');
  await page.getByRole('link', { name: 'Explore all 36 component families' }).click();
  await expect(page.getByRole('region', { name: 'Component catalog' })).toBeVisible();
});

test('catalog displays only the chosen independent family rather than an unrelated group', async ({
  page,
}) => {
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  for (const id of [
    'CMP-01',
    'CMP-02',
    'CMP-04',
    'CMP-05',
    'CMP-06',
    'CMP-07',
    'CMP-08',
    'CMP-09',
    'CMP-10',
    'CMP-11',
    'CMP-12',
    'CMP-13',
    'CMP-15',
    'CMP-16',
    'CMP-17',
  ]) {
    await search.fill(id);
    const specimen = catalog.locator('[data-family="' + id + '"]');
    await expect(specimen.locator('[data-specimen-family]')).toHaveCount(1);
    await expect(specimen.locator('[data-specimen-family]')).toHaveAttribute(
      'data-specimen-family',
      id,
    );
  }
  await search.fill('CMP-05');
  await catalog.getByRole('textbox', { name: 'Document title' }).fill('Edited synthetic title');
  await expect(catalog.getByRole('textbox', { name: 'Document title' })).toHaveValue(
    'Edited synthetic title',
  );
  await search.fill('CMP-06');
  await catalog.getByRole('textbox', { name: 'Message', exact: true }).fill('Please review.');
  await expect(catalog.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue(
    'Please review.',
  );
});

test('canonical mark typography, icon grid and resolved token inspection follow the selected theme', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  await search.fill('CMP-01');
  for (const font of ['Allura', 'Dancing Script', 'Caveat']) {
    const mark = catalog.locator('[data-mark-font="' + font + '"]');
    await expect(mark).toHaveText('Alex Morgan');
    await expect(mark).toHaveCSS('font-family', new RegExp(font));
  }
  await search.fill('CMP-02');
  await expect(catalog.locator('.mudra-icon-specimens > div')).toHaveCount(19);
  await expect(catalog.getByText('Wordmark', { exact: true })).toBeVisible();
  await search.fill('CMP-36');
  const inspector = catalog.getByRole('region', { name: 'Token inspection' });
  await expect(inspector).toBeVisible();
  const primary = async () =>
    JSON.parse((await inspector.locator('[data-token-colors]').textContent())!).primary;
  const original = await primary();
  await page.locator('#showcase-intro').getByRole('button', { name: 'Dark', exact: true }).click();
  await expect.poll(primary).not.toBe(original);
  await page.getByRole('combobox', { name: 'Preview density' }).selectOption('Compact');
  await expect(inspector.locator('[data-token-variables]')).toContainText('"--control": "2rem"');
  await expect(page.locator('.mudra-app-scope').first()).toHaveAttribute('data-theme', 'Light');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('keyboard activation, choice controls and tab navigation work inside the catalog', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(route);
  const core = page.getByRole('region', { name: 'Core specimens' });
  const primary = core.getByRole('button', { name: 'Primary', exact: true });
  await primary.focus();
  await page.keyboard.press('Enter');
  await expect(core.getByRole('status')).toHaveText('Primary example activated');
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  await search.fill('CMP-08');
  const checkbox = catalog.getByRole('checkbox', { name: 'Required field' });
  await checkbox.focus();
  await page.keyboard.press('Space');
  await expect(checkbox).toBeChecked();
  await search.fill('CMP-10');
  const toggle = catalog.getByRole('switch', { name: 'Show hints' });
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(toggle).toBeChecked();
  await search.fill('CMP-13');
  await catalog.getByRole('tab', { name: 'Profile', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  const tab = catalog.getByRole('tab', { name: 'Appearance', exact: true });
  await expect(tab).toBeFocused();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(catalog.getByText('Appearance settings', { exact: true })).toBeVisible();
});

for (const width of [390, 1440]) {
  test(
    'representative component families reflow at 200% root text size at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route);
      const base = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).fontSize),
      );
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      const scaled = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).fontSize),
      );
      expect(scaled).toBeGreaterThanOrEqual(base * 2);
      const catalog = page.getByRole('region', { name: 'Component catalog' });
      const search = catalog.getByRole('searchbox', { name: 'Search components' });
      for (const id of ['CMP-01', 'CMP-03', 'CMP-05', 'CMP-08', 'CMP-13', 'CMP-17', 'CMP-36']) {
        await search.fill(id);
        const specimen = catalog.locator('[data-family="' + id + '"]');
        await expect(specimen).toBeVisible();
        const dimensions = await specimen.evaluate((node) => ({
          viewport: document.documentElement.clientWidth,
          root: document.documentElement.scrollWidth,
          width: node.clientWidth,
          content: node.scrollWidth,
        }));
        expect
          .soft(dimensions.root, id + ' document reflow')
          .toBeLessThanOrEqual(dimensions.viewport + 1);
        expect
          .soft(dimensions.content, id + ' specimen reflow')
          .toBeLessThanOrEqual(dimensions.width + 1);
      }
      await search.fill('CMP-05');
      const title = catalog.getByRole('textbox', { name: 'Document title' });
      await title.fill('Accessible resized title');
      await expect(title).toHaveValue('Accessible resized title');
    },
  );
}

test('input and choice variants retain actual native state and validation behavior', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  await search.fill('CMP-05');
  await expect(catalog.getByRole('textbox', { name: 'Loading input (example)' })).toBeDisabled();
  const title = catalog.getByRole('textbox', { name: 'Document title' });
  await title.focus();
  await expect(title).toBeFocused();
  await title.fill('Example agreement');
  await expect(title).toHaveValue('Example agreement');
  await search.fill('CMP-06');
  const message = catalog.getByRole('textbox', { name: 'Required message' });
  await expect(message).toHaveAttribute('aria-invalid', 'true');
  await message.fill('Please review.');
  await expect(message).not.toHaveAttribute('aria-invalid', 'true');
  await search.fill('CMP-07');
  const defaultRole = catalog.getByRole('combobox', { name: 'Default recipient role' });
  await expect(defaultRole).toHaveValue('signer');
  await defaultRole.selectOption('viewer');
  await expect(defaultRole).toHaveValue('viewer');
  const requiredRole = catalog.getByRole('combobox', { name: 'Recipient role', exact: true });
  await expect(requiredRole).toHaveAttribute('aria-invalid', 'true');
  await requiredRole.selectOption('signer');
  await expect(requiredRole).not.toHaveAttribute('aria-invalid', 'true');
  await search.fill('CMP-08');
  const checked = catalog.getByRole('checkbox', { name: 'Checked example' });
  await expect(checked).toBeChecked();
  await checked.uncheck();
  await expect(checked).not.toBeChecked();
  await search.fill('CMP-10');
  const enabled = catalog.getByRole('switch', { name: 'Enabled example' });
  await expect(enabled).toBeChecked();
  await enabled.click();
  await expect(enabled).not.toBeChecked();
});
