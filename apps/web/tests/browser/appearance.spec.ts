import { expect, test } from '@playwright/test';
const root = '/iframe.html?id=screens-ui-022-appearance-settings--';

test('appearance previews instantly but confirms only on acknowledgement and rolls back on failure', async ({
  page,
}) => {
  await page.goto(root + 'populated');
  await expect(page.locator('.mudra-theme-snapshot')).toHaveCount(7);
  const scope = page.locator('.mudra-scope').first();
  await expect(scope).toHaveAttribute('data-theme', 'Light');
  await page
    .getByRole('article', { name: 'Dark theme' })
    .getByRole('button', { name: 'Apply' })
    .click();
  await expect(scope).toHaveAttribute('data-theme', 'Dark');
  await expect(page.getByText('Confirmed: Light')).toBeVisible();
  await expect(page.getByText('Applying Dark — confirmation pending.')).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Voltage theme' }).getByRole('button', { name: 'Apply' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Simulate save failure' }).click();
  await expect(scope).toHaveAttribute('data-theme', 'Light');
  await expect(page.getByText('Previous confirmed appearance restored. Try again.')).toBeVisible();
  await page
    .getByRole('article', { name: 'My Imprint theme' })
    .getByRole('button', { name: 'Apply' })
    .click();
  await expect(scope).toHaveAttribute('data-theme', 'Voltage');
  await page.getByRole('button', { name: 'Simulate confirmation' }).click();
  await expect(page.getByText('Confirmed: My Imprint')).toBeVisible();
  await page.getByRole('button', { name: 'Reset application appearance to Light' }).click();
  await page.getByRole('button', { name: 'Simulate confirmation' }).click();
  await expect(scope).toHaveAttribute('data-theme', 'Light');
  await expect(page.getByText(/2 \/ 3 saved themes/)).toBeVisible();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: 'Follow system' }).click();
  await expect(scope).toHaveAttribute('data-theme', 'Dark');
  await page.getByRole('button', { name: 'Simulate confirmation' }).click();
  await expect(page.getByText('Confirmed: System')).toBeVisible();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(scope).toHaveAttribute('data-theme', 'Light');
});
test('full custom theme slots still permit a new preview and retain separate management actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(root + 'full');
  await expect(page.getByText(/3 \/ 3 saved themes/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create theme', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Create theme', exact: true }).click();
  await expect(page.getByText('Create draft requested', { exact: true })).toBeVisible();
  await page
    .getByRole('article', { name: 'My Imprint theme' })
    .getByRole('button', { name: 'More actions for My Imprint' })
    .click();
  await page.getByRole('menuitem', { name: 'Duplicate', exact: true }).click();
  await expect(page.getByText('Duplicate draft requested: My Imprint')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
