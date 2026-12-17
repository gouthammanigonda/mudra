import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=screens-ui-006-dashboard--';

test('UI-006 renders the shell, summary and five authorized fixture rows', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(route + 'populated');
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  const active = page.getByRole('link', { name: 'Dashboard' });
  await expect(active).toHaveAttribute('aria-current', 'page');
  const summary = page.getByRole('group', { name: 'Dashboard summary' });
  await expect(summary.getByRole('button')).toHaveCount(4);
  await summary.getByRole('button', { name: /Action required/i }).press('Enter');
  await expect(page.getByRole('status')).toHaveText('Preview action: actionRequired');
  const recent = page.getByRole('table', { name: 'Recent documents' });
  await expect(recent.locator('tbody tr')).toHaveCount(5);
  await recent.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByRole('status')).toHaveText('Preview action: Resume: Offer letter');
  await page.getByRole('button', { name: 'New document' }).click();
  await expect(page.getByRole('status')).toHaveText('Preview action: New document');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('list', { name: 'Recent documents' })).toBeVisible();
  const scope = page.locator('.mudra-preview');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  const results = await new AxeBuilder({ page })
    .include('.mudra-preview')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});

test('UI-006 distinguishes empty, loading and failed reads', async ({ page }) => {
  await page.goto(route + 'empty');
  await expect(page.getByText('No documents yet.')).toBeVisible();
  await page.goto(route + 'loading');
  await expect(page.getByText('Loading dashboard…')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Dashboard summary' })).toHaveCount(0);
  await page.goto(route + 'unavailable');
  await expect(page.getByText('Dashboard unavailable')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Dashboard summary' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('status')).toHaveText('Preview action: Retry');
});
