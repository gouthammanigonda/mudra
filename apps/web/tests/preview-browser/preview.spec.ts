import { expect, test } from '@playwright/test';

test('normal Vite preview opens existing screens without a backend session', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
  });
  await page.goto('/preview');
  await expect(page.getByText('Mudra · Local FE review')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Component catalog' })).toBeVisible();
  await page.goto('/preview?screen=dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  await page.goto('/preview?screen=viewer');
  await expect(page.getByRole('img', { name: 'Rendered PDF page 1' })).toBeVisible();
  await page.goto('/preview?screen=sign-in');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  expect(apiRequests).toEqual([]);
});
