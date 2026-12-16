import { expect, test } from '@playwright/test';

const root = '/iframe.html?id=screens-ui-020-submission-status--';

test('submission status keeps final actions gated by confirmed access and refresh', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(root + 'waiting');
  await expect(page.getByRole('heading', { name: 'You’ve made your mark.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download final PDF' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Review my submitted fields' }).click();
  await expect(page.getByText('Review submitted fields requested')).toBeVisible();
  await page.getByRole('button', { name: 'Refresh status' }).click();
  await expect(page.getByRole('button', { name: 'Refresh status' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Review my submitted fields' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Simulate refresh failure' }).click();
  await expect(page.getByText('Status refresh failed', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh status' })).toBeEnabled();
  await page.getByRole('button', { name: 'Simulate finalizing' }).click();
  await expect(page.getByText('Preparing final PDF', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download final PDF' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Simulate completed without final access' }).click();
  await expect(page.getByText('Final access required')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download final PDF' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Simulate authorized final artifact' }).click();
  await page.getByRole('button', { name: 'Download final PDF' }).click();
  await expect(page.getByText('Download final requested — no actual PDF')).toBeVisible();
  await page.getByRole('button', { name: 'Simulate refresh failure' }).click();
  await expect(page.getByRole('button', { name: 'Download final PDF' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Simulate access loss' }).click();
  await expect(page.getByRole('heading', { name: 'This document is unavailable.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'You’ve made your mark.' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('failed finalization retains submission without recipient retry or edit controls', async ({
  page,
}) => {
  await page.goto(root + 'failed');
  await expect(page.getByText('Recovery is handled by the document owner')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry finalization' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Finish signing' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Download final PDF' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Review my submitted fields' })).toBeVisible();
});
