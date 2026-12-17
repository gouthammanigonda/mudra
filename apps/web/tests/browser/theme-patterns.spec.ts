import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=theme-presentation--specimens';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: theme and catalog presentation`, async ({ page }) => {
      await page.goto(`${route}&args=preset:${preset};density:${density}`);
      const outer = page.locator('.mudra-preview').first();
      await expect(outer).toHaveAttribute('data-theme', preset);
      const studio = page.getByRole('region', { name: 'Theme Studio' });
      await expect(studio.getByText('Theme validation passed.')).toBeVisible();
      await studio.getByRole('tab', { name: 'Form' }).click();
      await expect(studio.getByRole('textbox', { name: 'Document title' })).toBeVisible();
      await studio.getByRole('combobox', { name: 'Preview width' }).click();
      await page.getByRole('option', { name: 'Mobile', exact: true }).click();
      await expect(studio.locator('.mudra-theme-preview')).toHaveAttribute('data-width', 'mobile');
      const catalog = page.getByRole('region', { name: 'Component catalog' });
      await catalog.getByRole('searchbox', { name: 'Search components' }).fill('Button');
      const disabled = catalog.getByRole('group', {
        name: 'primary · medium · disabled',
        exact: true,
      });
      await expect(
        disabled.getByRole('button', { name: 'Example action', exact: true }),
      ).toBeDisabled();
      await expect(disabled.getByRole('button', { name: /^Copy JSX:/ })).toBeEnabled();
      const lightCard = page.getByRole('article', { name: 'Light theme' });
      await lightCard.getByRole('button', { name: 'Customize' }).click();
      await expect(page.getByRole('status', { name: 'Card action feedback' })).toHaveText(
        'Customize Light',
      );
      await catalog.getByRole('searchbox', { name: 'Search components' }).fill('Status indicator');
      await expect(catalog.getByRole('button', { name: 'CMP-17 Status indicator' })).toBeVisible();
      const results = await new AxeBuilder({ page })
        .include('.mudra-preview')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('invalid draft blocks save and preserves outer appearance', async ({ page }) => {
  await page.goto(route);
  const outer = page.locator('.mudra-preview').first();
  const studio = page.getByRole('region', { name: 'Theme Studio' });
  const primary = studio.getByRole('textbox', { name: 'Primary hex' });
  const before = await outer.evaluate((node) =>
    getComputedStyle(node).getPropertyValue('--primary'),
  );
  await primary.fill('#ABC');
  await expect(studio.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await expect(primary).toHaveValue('#ABC');
  await studio.getByRole('button', { name: 'Edit Primary', exact: true }).click();
  await expect(primary).toBeFocused();
  await primary.fill('#000000');
  await expect(outer).toHaveAttribute('data-theme', 'Light');
  expect(await outer.evaluate((node) => getComputedStyle(node).getPropertyValue('--primary'))).toBe(
    before,
  );
  await studio.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(studio.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
});

test('contrast summary focuses the specific editable color', async ({ page }) => {
  await page.goto(route);
  const studio = page.getByRole('region', { name: 'Theme Studio' });
  const text = studio.getByRole('textbox', { name: 'Text hex', exact: true });
  const background = studio.getByRole('textbox', { name: 'Background hex', exact: true });
  await text.fill(await background.inputValue());
  const issue = studio
    .locator('.mudra-theme-issue')
    .filter({ hasText: 'Body text: text / canvas' });
  await expect(issue).toContainText('1.00:1 (requires 4.5:1)');
  await issue.getByRole('button', { name: 'Edit Text', exact: true }).click();
  await expect(text).toBeFocused();
  await issue.getByRole('button', { name: 'Edit Background' }).click();
  await expect(background).toBeFocused();
  await expect(studio.getByRole('button', { name: 'Save & Apply' })).toBeDisabled();
});

test('reset to base only discards unsaved changes after confirmation', async ({ page }) => {
  await page.goto(route);
  const studio = page.getByRole('region', { name: 'Theme Studio' });
  const primary = studio.getByRole('textbox', { name: 'Primary hex' });
  const original = await primary.inputValue();
  const reset = studio.getByRole('button', { name: 'Reset to base', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Reset to base theme?' });
  await primary.fill('#ABC');
  await reset.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await expect(reset).toBeFocused();
  await expect(primary).toHaveValue('#ABC');
  await reset.click();
  await dialog.getByRole('button', { name: 'Reset to base', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(primary).toHaveValue(original);
  await expect(studio.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  await reset.click();
  await expect(dialog).toBeHidden();
});

test('theme patterns remain within 320px at 200 percent text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(route);
  await page.getByRole('heading', { name: 'Theme and showcase patterns' }).waitFor();
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  const outer = page.locator('.mudra-preview').first();
  const studio = page.getByRole('region', { name: 'Theme Studio' });
  const panels = studio.getByRole('tablist', { name: 'Theme Studio panels' });
  await expect(studio.getByRole('tabpanel', { name: 'Controls' })).toBeVisible();
  await expect(studio.getByRole('tabpanel', { name: 'Preview' })).toBeHidden();
  await expect(studio.getByRole('textbox', { name: 'Primary hex' })).toBeVisible();
  expect(await outer.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  const controlsTab = panels.getByRole('tab', { name: 'Controls' });
  await controlsTab.focus();
  await controlsTab.press('ArrowRight');
  const preview = studio.getByRole('tabpanel', { name: 'Preview' });
  await expect(preview).toBeVisible();
  await expect(studio.getByRole('textbox', { name: 'Primary hex' })).toBeHidden();
  await preview.getByRole('tab', { name: 'Form' }).click();
  const form = preview.getByRole('tabpanel', { name: 'Form' });
  const title = form.getByRole('textbox', { name: 'Document title' });
  await title.fill('Example title');
  await controlsTab.click();
  await panels.getByRole('tab', { name: 'Preview' }).click();
  await expect(title).toHaveValue('Example title');
  expect(await outer.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test('the desktop action bar leaves keyboard focus visible', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(route);
  const studio = page.getByRole('region', { name: 'Theme Studio' });
  const radius = studio.getByRole('slider', { name: 'Base radius' });
  await radius.waitFor();

  for (let step = 0; step < 80; step += 1) {
    await page.keyboard.press('Tab');
    if (await radius.evaluate((element) => element === document.activeElement)) break;
  }
  await expect(radius).toBeFocused();
  await expect
    .poll(async () => {
      const control = await radius.boundingBox();
      const actions = await studio.locator('.mudra-studio-actions').boundingBox();
      return !!control && !!actions && control.y >= 0 && control.y + control.height <= actions.y;
    })
    .toBe(true);
});

test('catalog indexes all 36 families and opens the existing interactive stories', async ({
  page,
}) => {
  await page.goto(route + '&args=preset:Dark;density:Comfortable');
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const matching = catalog.getByRole('group', { name: 'Matching components' }).getByRole('button');
  await expect(matching).toHaveCount(36);
  const familyIds = (await matching.allTextContents()).map((text) => text.slice(0, 6));
  expect(familyIds).toEqual(
    Array.from({ length: 36 }, (_, i) => 'CMP-' + String(i + 1).padStart(2, '0')),
  );
  const categories = catalog.getByRole('combobox', { name: 'Category' });
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  const searchStatus = catalog.getByRole('status', { name: 'Search feedback' });
  await expect(searchStatus).toBeEmpty();
  await search.fill('CMP-03');
  const examples = catalog.getByRole('group', { name: 'Button examples' });
  await expect(examples.locator('.mudra-source-example')).toHaveCount(81);
  const pending = examples.getByRole('group', {
    name: 'icon · large · pending · more',
    exact: true,
  });
  const button = pending.getByRole('button', { name: 'Working…', exact: true });
  await expect(button).toHaveAttribute('aria-busy', 'true');
  await expect(button).toHaveClass(/mudra-button--icon mudra-button--large/);
  await expect(button).toBeDisabled();
  await search.clear();
  await categories.click();
  await page.getByRole('option', { name: 'PDF and signing', exact: true }).click();
  await expect(matching).toHaveCount(6);
  await search.fill('CMP-09');
  await expect(searchStatus).toHaveText('No matching components.');
  await search.fill('CMP-32');
  await expect(matching).toHaveCount(1);
  await expect(searchStatus).toBeEmpty();
  await catalog.getByRole('link', { name: 'Open Mark creation specimens' }).click();
  await expect(page.getByRole('heading', { name: 'CMP-32 Mark creation' })).toBeVisible();
  await expect(page.locator('.mudra-preview').first()).toHaveAttribute('data-theme', 'Dark');
});

test('source-owned examples copy exact JSX and keep controlled inputs interactive', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          document.documentElement.dataset.copiedJsx = text;
        },
      },
    });
  });
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  await search.fill('CMP-03');
  const specimen = catalog.getByRole('group', { name: 'primary · small · default', exact: true });
  await specimen.getByRole('button', { name: 'Example action', exact: true }).press('Enter');
  await expect(catalog.getByRole('status', { name: 'Copy feedback' })).toHaveText(
    'Copied primary · small · default',
  );
  await expect(page.locator('html')).toHaveAttribute(
    'data-copied-jsx',
    /size="small".*variant="primary"/,
  );
  const pending = catalog.getByRole('group', {
    name: 'icon · large · pending · more',
    exact: true,
  });
  await pending.getByRole('button', { name: /^Copy JSX:/ }).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-copied-jsx',
    /variant="icon".*icon="more".*pendingLabel=/,
  );
  await search.fill('CMP-05');
  const input = catalog.getByRole('group', { name: 'text · small · default', exact: true });
  await input.getByRole('textbox').fill('Changed sample');
  await expect(input.getByRole('textbox')).toHaveValue('Changed sample');
  await input.getByRole('button', { name: /^Copy JSX:/ }).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-copied-jsx',
    /useState\("Example agreement"\)/,
  );
});

test('selection catalog uses actual interactive AntD controls and copies initial JSX', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          document.documentElement.dataset.copiedJsx = text;
        },
      },
    });
  });
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  await search.fill('CMP-07');
  const select = catalog.getByRole('group', { name: 'medium · searchable', exact: true });
  await select.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Viewer', exact: true }).click();
  await expect(select).toContainText('Viewer');
  await select.getByRole('button', { name: /^Copy JSX:/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-copied-jsx', /showSearch/);
  await search.fill('CMP-08');
  const mixed = catalog.getByRole('group', { name: 'mixed', exact: true }).getByRole('checkbox');
  await expect(mixed).toHaveAttribute('aria-checked', 'mixed');
  await mixed.press('Space');
  await expect(mixed).toBeChecked();
  await search.fill('CMP-09');
  const radio = catalog.getByRole('group', { name: 'clearable', exact: true });
  await radio.getByRole('button', { name: 'Clear selection' }).click();
  await expect(radio.getByRole('radio', { name: 'Viewer' })).not.toBeChecked();
  await search.fill('CMP-10');
  const toggle = catalog
    .getByRole('group', { name: 'medium · off', exact: true })
    .getByRole('switch');
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await search.fill('CMP-11');
  const date = catalog.getByRole('group', { name: 'medium · selected', exact: true });
  await expect(date.getByRole('textbox')).toHaveValue('01/12/2026');
  await search.fill('CMP-12');
  const radius = catalog.getByRole('group', { name: 'Radius', exact: true }).getByRole('slider');
  await radius.press('ArrowRight');
  await expect(radius).toHaveAttribute('aria-valuenow', '10');
  const color = catalog.getByRole('group', { name: 'Color · invalid-hex', exact: true });
  await expect(color.getByText('Enter a six-digit hex color.')).toBeVisible();
  await color.getByRole('textbox', { name: 'Primary color hex' }).fill('#123456');
  await expect(color.getByRole('button', { name: 'Primary color #123456' })).toBeVisible();
});

test('navigation and table catalog examples preserve controlled behavior and copy actual source', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          document.documentElement.dataset.copiedJsx = text;
        },
      },
    });
  });
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  await search.fill('CMP-13');
  const tabs = catalog.getByRole('group', { name: 'Settings tabs', exact: true });
  await tabs.getByRole('tab', { name: 'Profile' }).press('ArrowRight');
  await expect(tabs.getByRole('tab', { name: 'Appearance' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await tabs.getByRole('button', { name: /^Copy JSX:/ }).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-copied-jsx',
    /<TabExamples mode="tabs" \/>/,
  );
  await search.fill('CMP-14');
  const drawer = catalog.getByRole('group', { name: 'drawer navigation', exact: true });
  await drawer.getByRole('button', { name: 'Open navigation' }).click();
  const sheet = page.getByRole('dialog', { name: 'Workspace navigation' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('link', { name: 'Documents' }).click();
  await expect(sheet).toBeHidden();
  await search.fill('CMP-15');
  const steps = catalog.getByRole('group', { name: 'interactive steps', exact: true });
  await steps.getByRole('button', { name: /Upload/ }).press('Enter');
  await expect(steps.getByRole('status')).toHaveText('Requested step: upload');
  await search.fill('CMP-18');
  const table = catalog.getByRole('group', { name: 'Sortable and paginated', exact: true });
  await table.getByRole('button', { name: 'Next page' }).click();
  await expect(table.getByRole('table', { name: 'Document results' }).getByRole('row')).toHaveCount(
    2,
  );
  await search.fill('CMP-19');
  const filters = catalog.getByRole('group', {
    name: 'Search, status, sort and date',
    exact: true,
  });
  await filters.getByRole('searchbox', { name: 'Search documents' }).fill('rental');
  await expect(
    filters.getByRole('table', { name: 'Document results' }).getByRole('row'),
  ).toHaveCount(2);
});

test('feedback catalog shows actual scoped overlays and recovery actions', async ({ page }) => {
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  await search.fill('CMP-20');
  const menu = catalog.getByRole('group', { name: 'menu', exact: true });
  await menu.getByRole('button', { name: 'More actions' }).press('Enter');
  await page.getByRole('menuitem', { name: 'Rename' }).press('Enter');
  await expect(menu.getByRole('status')).toHaveText('Selected: Rename');
  await search.fill('CMP-21');
  const pending = catalog.getByRole('group', { name: 'pending', exact: true });
  await pending.getByRole('button', { name: 'Open confirmation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Confirm action' });
  await expect(dialog.getByRole('button', { name: 'Cancel action' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Working…' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Finish sample' }).click();
  await expect(dialog).toBeHidden();
  await search.fill('CMP-22');
  const toast = catalog.getByRole('group', { name: 'toast', exact: true });
  await toast.getByRole('button', { name: 'Show error toast' }).click();
  await expect(toast.getByRole('alert')).toHaveText('Error toast. Could not save.');
  await toast.getByRole('button', { name: 'Dismiss Error toast' }).click();
  await search.fill('CMP-23');
  const error = catalog.getByRole('group', { name: 'error', exact: true });
  await error.getByRole('button', { name: 'Retry' }).click();
  await expect(error.getByText('Retry requested.')).toBeVisible();
});

test('document and PDF catalog examples expose actual controlled interactions', async ({
  page,
}) => {
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog', exact: true }).first();
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  await search.fill('CMP-24');
  const rows = catalog.getByRole('group', { name: 'Transfer and reorder', exact: true });
  const contract = rows.getByRole('group', { name: 'Contract.pdf' });
  await contract.getByRole('button', { name: 'Cancel' }).click();
  await expect(contract.getByText('Cancelled', { exact: true })).toBeVisible();
  await search.fill('CMP-25');
  const recipients = catalog.getByRole('group', {
    name: 'Recipient editor and delivery',
    exact: true,
  });
  const editor = recipients.getByRole('group', { name: 'Recipient 1' });
  await editor.getByRole('textbox', { name: 'Recipient name' }).fill('Example');
  await expect(editor.getByRole('textbox', { name: 'Recipient name' })).toHaveValue('Example');
  await search.fill('CMP-26');
  const metrics = catalog.getByRole('group', { name: 'Dashboard counts', exact: true });
  await metrics.getByRole('button', { name: /Drafts/ }).click();
  await expect(metrics.getByRole('status')).toHaveText('Filter requested: drafts');
  await search.fill('CMP-27');
  await expect(
    catalog
      .getByRole('group', { name: 'Empty activity', exact: true })
      .getByText('No activity yet.'),
  ).toBeVisible();
  await search.fill('CMP-28');
  const frame = catalog.getByRole('group', { name: 'Workspace controls', exact: true });
  await frame.getByRole('button', { name: 'Zoom in' }).click();
  await expect(frame.getByText('125%', { exact: true })).toBeVisible();
  await search.fill('CMP-29');
  const palette = catalog.getByRole('group', { name: 'Field types', exact: true }).first();
  await expect(palette.getByRole('button', { name: 'Signature', exact: true })).toBeVisible();
  await search.fill('CMP-30');
  const properties = catalog.getByRole('group', { name: 'Text properties', exact: true });
  await properties.getByRole('textbox', { name: 'Placeholder' }).fill('Example');
  await expect(properties.getByRole('textbox', { name: 'Placeholder' })).toHaveValue('Example');
  await search.fill('CMP-31');
  const navigator = catalog.getByRole('group', {
    name: 'Required and optional fields',
    exact: true,
  });
  await navigator.getByRole('button', { name: 'Next required' }).click();
  await expect(navigator.getByRole('status')).toHaveText('Field requested: sign');
  await search.fill('CMP-32');
  const mark = catalog.getByRole('group', { name: 'Type signature', exact: true });
  await mark.getByRole('textbox', { name: 'Mark text' }).fill('Example');
  await expect(mark.getByRole('button', { name: 'Apply to this field' })).toBeEnabled();
  await search.fill('CMP-33');
  const review = catalog.getByRole('group', { name: 'Pending submission', exact: true });
  await expect(review.getByRole('button', { name: 'Submitting…' })).toBeDisabled();
});

test('theme catalog examples include pending, invalid and finite nested catalog states', async ({
  page,
}) => {
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog', exact: true }).first();
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  await search.fill('CMP-34');
  const applying = catalog.getByRole('group', { name: 'Applying theme', exact: true });
  await expect(applying.getByRole('button', { name: 'Applying…' })).toBeDisabled();
  await search.fill('CMP-35');
  const invalid = catalog.getByRole('group', { name: 'Invalid color draft', exact: true });
  await expect(invalid.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await search.fill('CMP-36');
  const nested = catalog.getByRole('group', { name: 'Search and filter catalog', exact: true });
  await expect(
    nested.getByRole('group', { name: 'Matching components' }).getByRole('button'),
  ).toHaveCount(3);
  await nested.getByRole('searchbox', { name: 'Search components' }).fill('Button');
  await expect(
    nested.getByRole('group', { name: 'Matching components' }).getByRole('button'),
  ).toHaveCount(1);
});

test('real clipboard permission copies source and denied clipboard exposes fallback', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(route);
  const catalog = page.getByRole('region', { name: 'Component catalog', exact: true }).first();
  await catalog.getByRole('searchbox', { name: 'Search components' }).fill('CMP-03');
  const primary = catalog.getByRole('group', { name: 'primary · small · default', exact: true });
  await primary.getByRole('button', { name: 'Example action', exact: true }).click();
  await expect(catalog.getByRole('status', { name: 'Copy feedback' })).toHaveText(
    'Copied primary · small · default',
  );
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('<Button');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new DOMException('Denied', 'NotAllowedError');
        },
      },
    });
  });
  await primary.getByRole('button', { name: /^Copy JSX:/ }).click();
  await expect(catalog.getByRole('status', { name: 'Copy feedback' })).toContainText(
    'Clipboard unavailable',
  );
  await expect(catalog.locator('.mudra-source-code')).toContainText('<Button');
});
