import { expect, test } from '@playwright/test';
const root = '/iframe.html?id=screens-ui-023-theme-studio--';
test('connected studio keeps drafts isolated, saves explicitly and deletes active theme to base', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(root + 'connected');
  const scope = page.locator('.mudra-scope').first();
  await page.getByRole('button', { name: 'Create theme', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create theme' });
  await dialog.getByRole('textbox', { name: 'Theme name' }).fill('dark');
  await expect(dialog.getByRole('button', { name: 'Open Theme Studio' })).toBeDisabled();
  await dialog.getByRole('textbox', { name: 'Theme name' }).fill('My local theme');
  await dialog.getByRole('combobox', { name: 'Base preset' }).click();
  await page.getByRole('option', { name: 'Dark', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Dark', exact: true })).toBeHidden();
  await dialog.getByRole('button', { name: 'Open Theme Studio' }).click();
  const studio = page.getByRole('region', { name: 'Theme Studio screen' });
  await expect(studio).toBeVisible();
  await expect(scope).toHaveAttribute('data-theme', 'Light');
  await expect(studio.locator('.mudra-preview')).toHaveAttribute('data-theme', 'Dark');
  await studio.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('article', { name: 'My local theme theme' })).toBeVisible();
  await expect(scope).toHaveAttribute('data-theme', 'Light');
  await page
    .getByRole('article', { name: 'My local theme theme' })
    .getByRole('button', { name: 'Apply' })
    .click();
  await expect(scope).toHaveAttribute('data-theme', 'Dark');
  await page
    .getByRole('article', { name: 'My local theme theme' })
    .getByRole('button', { name: 'More actions for My local theme' })
    .click();
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Delete custom theme?' })
    .getByRole('button', { name: 'Delete theme' })
    .click();
  await expect(page.getByText('Confirmed: Dark')).toBeVisible();
  await expect(page.getByRole('article', { name: 'My local theme theme' })).toHaveCount(0);
});
test('full slots allow isolated preview but block save; unsaved changes require discard confirmation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(root + 'full-slots');
  await page.getByRole('button', { name: 'Create theme', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create theme' });
  await dialog.getByRole('textbox', { name: 'Theme name' }).fill('Fourth');
  await dialog.getByRole('button', { name: 'Open Theme Studio' }).click();
  const studio = page.getByRole('region', { name: 'Theme Studio screen' });
  await expect(studio.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await expect(studio.getByRole('button', { name: 'Save & Apply' })).toBeDisabled();
  await studio.getByRole('textbox', { name: 'Theme name' }).fill('Changed');
  await studio.getByRole('button', { name: 'Back to Appearance' }).click();
  await page
    .getByRole('dialog', { name: 'Discard unsaved changes?' })
    .getByRole('button', { name: 'Keep editing' })
    .click();
  await expect(studio.getByRole('textbox', { name: 'Theme name' })).toHaveValue('Changed');
  await studio.getByRole('button', { name: 'Back to Appearance' }).click();
  await page
    .getByRole('dialog', { name: 'Discard unsaved changes?' })
    .getByRole('button', { name: 'Discard changes' })
    .click();
  await expect(page.getByText(/3 \/ 3 saved themes/)).toBeVisible();
});
