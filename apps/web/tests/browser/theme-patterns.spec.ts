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
      await expect(page.getByRole('option', { name: 'Mobile', exact: true })).toBeHidden();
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
      await catalog.getByRole('searchbox', { name: 'Search components' }).fill('Card');
      await expect(catalog.getByRole('button', { name: 'CMP-16 Card' })).toBeVisible();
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

test('catalog indexes only the five approved families and opens existing interactive stories', async ({
  page,
}) => {
  await page.goto(route + '&args=preset:Dark;density:Comfortable');
  const catalog = page.getByRole('region', { name: 'Component catalog' });
  const matching = catalog.getByRole('group', { name: 'Matching components' }).getByRole('button');
  await expect(matching).toHaveCount(5);
  const familyIds = (await matching.allTextContents()).map((text) => text.slice(0, 6));
  expect(familyIds).toEqual(['CMP-01', 'CMP-02', 'CMP-03', 'CMP-16', 'CMP-21']);
  const categories = catalog.getByRole('combobox', { name: 'Category' });
  const search = catalog.getByRole('searchbox', { name: 'Search components' });
  const searchStatus = catalog.getByRole('status', { name: 'Search feedback' });
  await expect(searchStatus).toBeEmpty();
  for (const excluded of ['CMP-05', 'CMP-07', 'CMP-20', 'CMP-22', 'CMP-36']) {
    await search.fill(excluded);
    await expect(matching).toHaveCount(0);
    await expect(searchStatus).toHaveText('No matching components.');
  }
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
  await page.getByRole('option', { name: 'Overlays', exact: true }).click();
  await expect(matching).toHaveCount(1);
  await expect(searchStatus).toBeEmpty();
  await catalog.getByRole('link', { name: 'Open Dialog (Modal) specimens' }).click();
  await expect(page.getByRole('heading', { name: 'CMP-21 Dialog and sheet' })).toBeVisible();
  await expect(page.locator('.mudra-preview').first()).toHaveAttribute('data-theme', 'Dark');
});

test('five catalog families copy exact JSX and keep interactive states usable', async ({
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

  await search.fill('CMP-01');
  const typeExamples = catalog.getByRole('group', { name: 'Typography examples' });
  await expect(typeExamples.locator('.mudra-source-example')).toHaveCount(11);
  await typeExamples
    .getByRole('group', { name: '3xl · hero', exact: true })
    .getByRole('button', { name: /^Copy JSX:/ })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-copied-jsx', /<Typography.*size="3xl"/);

  await search.fill('CMP-02');
  const iconExamples = catalog.getByRole('group', { name: 'Icon examples' });
  await expect(iconExamples.locator('.mudra-source-example')).toHaveCount(65);
  const decorative = iconExamples.getByRole('group', {
    name: 'decorative · file · 20',
    exact: true,
  });
  await expect(decorative.locator('svg')).toHaveAttribute('aria-hidden', 'true');
  await decorative.getByRole('button', { name: /^Copy JSX:/ }).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-copied-jsx',
    /<Icon name="file" size=\{20\} \/>/,
  );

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

  await search.fill('CMP-16');
  const cardExamples = catalog.getByRole('group', { name: 'Card examples' });
  await expect(cardExamples.locator('.mudra-source-example')).toHaveCount(5);
  const summaryEmphasis = cardExamples.getByRole('group', {
    name: 'Summary · emphasis',
    exact: true,
  });
  await summaryEmphasis.getByRole('button', { name: /Action required/ }).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-copied-jsx',
    /<SummaryCard label="Action required" value=\{2\} emphasis onSelect=\{\(\) => undefined\} \/>/,
  );
  const summaryDisabled = cardExamples.getByRole('group', {
    name: 'Summary · disabled',
    exact: true,
  });
  await expect(summaryDisabled.getByRole('button', { name: /Archived/ })).toBeDisabled();
  await summaryDisabled.getByRole('button', { name: /^Copy JSX:/ }).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-copied-jsx',
    /<SummaryCard label="Archived" value=\{0\} disabled onSelect=\{\(\) => undefined\} \/>/,
  );

  await search.fill('CMP-21');
  const dialogExamples = catalog.getByRole('group', { name: 'Dialog (Modal) examples' });
  await expect(dialogExamples.locator('.mudra-source-example')).toHaveCount(4);
  const defaultDialog = dialogExamples.getByRole('group', { name: 'Default', exact: true });
  await defaultDialog.getByRole('button', { name: /^Copy JSX:/ }).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-copied-jsx',
    /<DialogExample variant="default" \/>/,
  );
  await expect(page.locator('html')).not.toHaveAttribute('data-copied-jsx', /<Sheet/);
  const trigger = defaultDialog.getByRole('button', { name: 'Open dialog' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Confirm action' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm action' }).click();
  await expect(dialog).toBeHidden();
  await expect(defaultDialog.getByRole('status')).toHaveText('State: Confirmed');
  await expect(trigger).toBeFocused();

  const pendingDialog = dialogExamples.getByRole('group', { name: 'Pending', exact: true });
  await pendingDialog.getByRole('button', { name: 'Open pending dialog' }).click();
  await expect(dialog.getByRole('button', { name: 'Cancel action' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Working…' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Finish sample' }).click();
  await expect(dialog).toBeHidden();

  const noFooter = dialogExamples.getByRole('group', { name: 'Without footer', exact: true });
  await noFooter.getByRole('button', { name: 'Open dialog' }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cancel action' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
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
