import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=screens-ui-026-shared-states--examples';

test('shared states demonstrate loading, empty, safe retry and truthful feedback', async ({
  page,
}) => {
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(route);
    const loading = page.getByRole('region', { name: 'Loading', exact: true });
    await expect(loading.locator('[aria-busy="true"]')).toBeVisible();
    await expect(loading.locator('.mudra-shared-state-row')).toHaveCount(3);
    await page.getByRole('button', { name: 'New document' }).click();
    await expect(page.getByText('Synthetic new document requested', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Synthetic retry requested', { exact: true })).toBeVisible();
    await expect(page.getByText('Draft saved (example)', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});
