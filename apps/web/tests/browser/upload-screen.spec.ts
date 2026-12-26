import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=screens-ui-010-upload-pdfs--';

test('UI-010 reorders, selects, removes and previews synthetic ready files', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(route + 'ready');
  const first = page.getByRole('group', { name: 'Service agreement.pdf' });
  const second = page.getByRole('group', { name: 'Schedule.pdf' });
  await second.getByRole('button', { name: 'Move up' }).click();
  const rows = page.locator('.mudra-upload-row');
  await expect(rows.first()).toContainText('Schedule.pdf');
  await second.getByRole('button', { name: 'Preview' }).click();
  await expect(page.locator('.mudra-sample-paper')).toContainText('Schedule.pdf');
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await first.getByRole('button', { name: 'Remove' }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await expect(page.getByRole('status')).toHaveText('Preview action: Add recipients');
  await page.setViewportSize({ width: 390, height: 844 });
  const scope = page.locator('.mudra-preview');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  const results = await new AxeBuilder({ page })
    .include('.mudra-preview')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});

test('UI-010 prevents advancement with failed, empty or unavailable uploads', async ({ page }) => {
  await page.goto(route + 'transfers');
  const next = page.getByRole('button', { name: 'Add recipients' });
  await expect(next).toBeDisabled();
  const uploading = page.getByRole('group', { name: 'Uploading sample.pdf' });
  await uploading.getByRole('button', { name: 'Cancel' }).click();
  await expect(uploading).toContainText('Cancelled');
  const failed = page.getByRole('group', { name: 'Failed sample.pdf' });
  await failed.getByRole('button', { name: 'Retry' }).click();
  await expect(failed).toContainText('Uploading');
  await expect(next).toBeDisabled();
  await page.goto(route + 'empty');
  await expect(next).toBeDisabled();
  await page.goto(route + 'unavailable');
  await expect(page.getByText('Upload limits unavailable')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Browse files' })).toBeDisabled();
  await expect(next).toBeDisabled();
});

test('UI-010 passes accessibility across remaining themes, states and 320px reflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const preset of ['Dark', 'Voltage', 'Ultraviolet', 'Afterglow']) {
    await page.goto(`${route}ready&args=preset:${preset};density:Default`);
    await expect(page.locator('.mudra-preview')).toHaveAttribute('data-theme', preset);
    await expect(page.locator('[aria-current="step"]')).toContainText('Upload');
    const results = await new AxeBuilder({ page })
      .include('.mudra-preview')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  }

  for (const scenario of ['transfers', 'empty', 'unavailable']) {
    await page.goto(route + scenario);
    await expect(page.locator('.mudra-preview')).toBeVisible();
    const results = await new AxeBuilder({ page })
      .include('.mudra-preview')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  }

  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(`${route}ready&args=preset:Light;density:Compact`);
  const scope = page.locator('.mudra-preview');
  expect(await scope.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test('UI-010 supports keyboard navigation on Save & exit and Back actions', async ({ page }) => {
  await page.goto(route + 'ready');
  const saveExit = page.getByRole('button', { name: 'Save & exit' });
  await saveExit.focus();
  await expect(saveExit).toBeFocused();
  await saveExit.press('Enter');
  await expect(page.getByRole('status')).toHaveText(
    'Preview action: Save & exit requested; no draft saved',
  );

  const back = page.getByRole('button', { name: 'Back' });
  await back.focus();
  await expect(back).toBeFocused();
  await back.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Preview action: Back');
});
