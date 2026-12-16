import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const root = '/iframe.html?id=screens-ui-023-theme-studio--connected';
test('export and import round trip requires explicit unique-name save and preserves confirmed appearance', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(root);
  const scope = page.locator('.mudra-scope').first();
  await page
    .getByRole('article', { name: 'My Imprint theme' })
    .getByRole('button', { name: 'More actions for My Imprint' })
    .click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const download = await pending;
  const path = await download.path();
  if (!path) throw new Error('Synthetic download unavailable');
  const bytes = await readFile(path);
  expect(Object.keys(JSON.parse(bytes.toString('utf8')))).toEqual([
    'schemaVersion',
    'name',
    'basePreset',
    'tokens',
  ]);
  expect(bytes.toString('utf8')).not.toContain('sample-1');
  await page.getByRole('button', { name: 'Import JSON' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import theme JSON' });
  await dialog
    .locator('input[type=file]')
    .setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.alloc(100001, 32),
    });
  await expect(dialog.getByRole('alert')).toContainText('100,000 bytes');
  await dialog
    .locator('input[type=file]')
    .setInputFiles({ name: 'theme.json', mimeType: 'application/json', buffer: bytes });
  await expect(dialog.getByText('Theme file validated', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Open imported preview' }).click();
  const studio = page.getByRole('region', { name: 'Theme Studio screen' });
  await expect(studio.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await expect(scope).toHaveAttribute('data-theme', 'Light');
  await expect(studio.locator('.mudra-preview')).toHaveAttribute('data-theme', 'Voltage');
  await studio.getByRole('textbox', { name: 'Theme name' }).fill('Imported example');
  await studio.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Imported example theme' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'My Imprint theme' })).toBeVisible();
  await expect(page.getByText(/3 \/ 3 saved themes/)).toBeVisible();
  await expect(scope).toHaveAttribute('data-theme', 'Light');
});
