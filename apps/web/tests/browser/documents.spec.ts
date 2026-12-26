import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=screens-ui-007-documents--';

test('UI-007 filters synthetic rows and preserves owner-only archive scope', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(route + 'populated');
  const table = page.getByRole('table', { name: 'Document results' });
  await expect(table.locator('tbody tr')).toHaveCount(6);
  await page
    .locator('.ant-segmented-item')
    .filter({ hasText: /^Received$/ })
    .click();
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(page.getByRole('checkbox', { name: 'Archived' })).toBeDisabled();
  const expired = table.getByRole('row').filter({ hasText: 'Vendor contract' });
  await expect(expired.getByRole('button')).toHaveCount(0);
  await expect(expired.locator('time')).toHaveCount(0);
  await expect(expired).not.toContainText('Received · PDF');
  await expect(expired).not.toContainText('Nov 22, 2026');
  await page
    .locator('.ant-segmented-item')
    .filter({ hasText: /^Owned$/ })
    .click();
  await expect(table.locator('tbody tr')).toHaveCount(4);
  await page.getByRole('checkbox', { name: 'Archived' }).check();
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(table).toContainText('Archived agreement');
  await page.locator('.ant-segmented-item').filter({ hasText: /^All$/ }).click();
  await expect(table.locator('tbody tr')).toHaveCount(3);
  await expect(table).toContainText('Vendor contract');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('searchbox', { name: 'Search document title' }).fill('Offer');
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await table.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByRole('status')).toHaveText('Preview action: Resume: Offer letter');
  await page.getByRole('searchbox', { name: 'Search document title' }).fill('not found');
  await expect(page.getByText('No matching documents. Try changing your filters.')).toBeVisible();
});

test('UI-007 mobile filters and error states stay usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(route + 'populated');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Filters' });
  await dialog.getByRole('combobox', { name: 'Status' }).click();
  await page.getByRole('option', { name: 'Completed', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Completed', exact: true })).toBeHidden();
  await dialog.getByRole('button', { name: 'Done' }).click();
  const list = page.getByRole('list', { name: 'Document results' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('Mutual NDA');
  const scope = page.locator('.mudra-preview');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  const results = await new AxeBuilder({ page })
    .include('.mudra-preview')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
  await page.goto(route + 'loading');
  await expect(page.getByText('Loading documents…')).toBeVisible();
  await page.goto(route + 'unavailable');
  await expect(page.getByText('Documents unavailable')).toBeVisible();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('status')).toHaveText('Preview action: Retry');
});

test('UI-007 supports pagination and page-size changes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(route + 'paginated');
  const table = page.getByRole('table', { name: 'Document results' });
  await expect(table.locator('tbody tr')).toHaveCount(10);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(table.locator('tbody tr')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await page.getByRole('combobox', { name: 'Rows per page' }).click();
  await page.getByRole('option', { name: '25', exact: true }).click();
  await expect(page.getByRole('option', { name: '25', exact: true })).toBeHidden();
  await expect(table.locator('tbody tr')).toHaveCount(12);
  await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled();
});
