import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=screens-ui-008-document-details--';

test('UI-008 active request exposes placeholders and owner actions', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(route + 'active');
  await expect(page.getByRole('heading', { name: 'Service agreement' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download final PDF' })).toHaveCount(0);
  await expect(page.getByText('1 of 2 signers completed')).toBeVisible();
  await page.getByRole('tab', { name: 'Activity' }).click();
  await expect(page.getByRole('list', { name: 'Activity timeline' })).toBeVisible();
  await page.getByRole('tab', { name: 'Overview' }).click();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByText('Page 2 / 2')).toBeVisible();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.getByText('125%')).toBeVisible();
  await page.getByRole('button', { name: 'Document actions' }).click();
  await page.getByRole('menuitem', { name: 'Cancel request' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel request' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep document' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Preview action: None');
  await page.setViewportSize({ width: 390, height: 844 });
  const scope = page.locator('.mudra-preview');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  const results = await new AxeBuilder({ page })
    .include('.mudra-preview')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});

test('UI-008 final download is exposed only in completed preview', async ({ page }) => {
  await page.goto(route + 'completed');
  await page.getByRole('button', { name: 'Download final PDF' }).click();
  await expect(page.getByRole('status')).toHaveText('Preview action: Download final PDF');
  await page.goto(route + 'draft');
  await expect(page.getByRole('button', { name: 'Resume draft' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download final PDF' })).toHaveCount(0);
  await page.goto(route + 'unavailable');
  await expect(page.getByText('Document unavailable')).toBeVisible();
});
