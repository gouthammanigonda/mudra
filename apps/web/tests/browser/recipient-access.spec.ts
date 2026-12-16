import { expect, test } from '@playwright/test';

const root = '/iframe.html?id=screens-ui-016-recipient-access--';

test('recipient entry never renders private data before resolution or after access loss', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(root + 'resolving');
  await expect(page.getByRole('heading', { name: 'Checking document access' })).toBeVisible();
  await expect(page.getByText('Service agreement · synthetic fixture')).toHaveCount(0);
  await page.goto(root + 'signing');
  await expect(page.getByRole('heading', { name: 'Signing workspace' })).toBeVisible();
  await expect(page.getByText('Service agreement · synthetic fixture')).toBeVisible();
  await page.getByRole('button', { name: 'Simulate access loss' }).click();
  await expect(page.getByRole('heading', { name: 'This document is unavailable.' })).toBeVisible();
  await expect(page.getByText('Service agreement · synthetic fixture')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Back to received documents' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Back to sign in' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('recipient retry and safe account actions stay separate from authorization', async ({
  page,
}) => {
  await page.goto(root + 'retryable');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Checking document access' })).toBeVisible();
  await page.goto(root + 'wrong-account');
  await page.getByRole('button', { name: 'Back to sign in' }).click();
  await expect(page.getByText('Safe sign-in requested')).toBeVisible();
  await expect(page.getByText('Service agreement · synthetic fixture')).toHaveCount(0);
  await page.goto(root + 'received-return');
  await page.getByRole('button', { name: 'Back to received documents' }).click();
  await expect(page.getByText('Received documents requested')).toBeVisible();
  for (const [story, heading] of [
    ['viewer', 'Read-only viewer'],
    ['submitted', 'Submitted fields'],
    ['final', 'Final document'],
  ]) {
    await page.goto(root + story);
    await expect(page.getByRole('heading', { name: heading! })).toBeVisible();
  }
  await page.goto(root + 'viewer&args=preset:Dark');
  await expect(page.locator('.mudra-scope')).toHaveAttribute('data-theme', 'Light');
});

test('canonical invitation specimen stays synthetic and denies access without private details', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(root + 'invitation');
  await expect(page.getByRole('heading', { name: 'You’ve been invited.' })).toBeVisible();
  await expect(page.getByText('Synthetic invitation · No actual access token')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('ui-016-implementation.png'), fullPage: true });
  await page.getByRole('button', { name: 'Review and sign' }).click();
  await expect(page.getByRole('heading', { name: 'Signing workspace' })).toBeVisible();
  await page.getByRole('button', { name: 'Simulate access loss' }).click();
  await expect(page.getByRole('heading', { name: 'This document is unavailable.' })).toBeVisible();
  await expect(page.getByText('Service agreement', { exact: false })).toHaveCount(0);
});

test('UI-025 denied layout remains centered and return actions remain permission-bound', async ({
  page,
}) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(root + 'wrong-account');
    const card = page.getByRole('region', { name: 'Document access' });
    await expect(
      card.getByRole('heading', { name: 'This document is unavailable.' }),
    ).toBeVisible();
    await expect(card.getByRole('button', { name: 'Back to sign in' })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Back to received documents' })).toHaveCount(0);
    const box = await card.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box!.x + box!.width / 2 - width / 2)).toBeLessThan(2);
    expect(box!.width).toBeLessThanOrEqual(580);
    await page.goto(root + 'unavailable');
    await expect(page.getByRole('button', { name: 'Back to sign in' })).toHaveCount(0);
    await expect(page.getByText('Service agreement · synthetic fixture')).toHaveCount(0);
  }
});
