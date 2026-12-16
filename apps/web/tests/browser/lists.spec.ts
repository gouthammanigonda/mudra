import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const preset of ['Light', 'Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
  for (const density of ['Compact', 'Default', 'Comfortable']) {
    test(`${preset} / ${density}: table, filters and pagination`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=display-lists-and-filters--specimens&args=preset:${preset};density:${density}`,
      );
      await expect(page.locator('.mudra-scope')).toHaveAttribute('data-theme', preset);
      const table = page.getByRole('table', { name: 'Document results' });
      await expect(table.getByRole('row')).toHaveCount(3);
      const pagination = page.getByRole('navigation', { name: 'Pagination' });
      const previous = pagination.locator('.ant-pagination-prev');
      const next = pagination.locator('.ant-pagination-next');
      await expect(previous).toHaveAttribute('aria-disabled', 'true');
      await expect(pagination).toContainText('1–2 of 3');
      await next.click();
      await expect(table.getByRole('row')).toHaveCount(2);
      await expect(pagination).toContainText('3–3 of 3');
      await expect(next).toHaveAttribute('aria-disabled', 'true');
      await table.getByRole('columnheader', { name: 'Updated' }).press('Enter');
      await expect(table.getByRole('columnheader', { name: 'Updated' })).toHaveAttribute(
        'aria-sort',
        'ascending',
      );
      const search = page.getByRole('searchbox', { name: 'Search documents' });
      await search.fill('rental');
      await expect(table.getByRole('row')).toHaveCount(2);
      await table.getByRole('button', { name: 'View Rental agreement' }).click();
      await expect(page.getByRole('status')).toHaveText('Selected: Rental agreement');
      await search.fill('unmatched');
      await expect(
        page.getByText('No matching documents. Try changing your filters.'),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Clear filters' }).click();
      await expect(table.getByRole('row')).toHaveCount(3);
      await page.getByRole('combobox', { name: 'Status', exact: true }).click();
      const statusOptions = page.getByRole('listbox', { name: 'Status', exact: true });
      await statusOptions.getByRole('option', { name: 'Completed', exact: true }).click();
      await expect(statusOptions).toBeHidden();
      await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
      await expect(table.getByRole('row')).toHaveCount(2);
      const results = await new AxeBuilder({ page })
        .include('.mudra-scope')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test('mobile stacked results and filters reflow at 320px and enlarged text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/iframe.html?id=display-lists-and-filters--specimens');
  const list = page.getByRole('list', { name: 'Document results' });
  await expect(list).toBeVisible();
  await expect(page.getByRole('table', { name: 'Document results' })).toHaveCount(0);
  await list.getByRole('button', { name: 'View Offer letter' }).click();
  await expect(page.getByRole('status')).toHaveText('Selected: Offer letter');
  const scope = page.locator('.mudra-scope');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});
