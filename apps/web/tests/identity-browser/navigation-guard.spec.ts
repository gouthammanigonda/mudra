import { Buffer } from 'node:buffer';
import { expect, test } from '@playwright/test';

const origin = 'https://127.0.0.1:3443';

test.use({ extraHTTPHeaders: { 'X-Mudra-Test-Web': 'react' } });

function minimalPdf(): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += String(index + 1) + ' 0 obj\n' + object + '\nendobj\n';
  });
  const xref = body.length;
  body += 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n';
  body += offsets
    .slice(1)
    .map((offset) => String(offset).padStart(10, '0') + ' 00000 n \n')
    .join('');
  body +=
    'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(body, 'ascii');
}

async function enterUploadRoute(page: import('@playwright/test').Page) {
  // The minimal identity fixture dashboard has no /documents/new link yet (no dashboard changes here).
  await page.evaluate(() => {
    window.history.pushState(null, '', '/documents/new');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('heading', { name: 'Add your documents' })).toBeVisible();
}

test('FE-NAV-01 data router blocks Back and Forward, follows blocked destination on discard and lets session expiry redirect', async ({
  page,
}) => {
  // Reuse the fixture's verified Google test account to enter /dashboard without extra emails.
  await page.route('https://accounts.google.com/o/oauth2/v2/auth?*', async (route) => {
    const authorization = new URL(route.request().url());
    const state = authorization.searchParams.get('state');
    const challenge = authorization.searchParams.get('code_challenge');
    if (!state || !challenge) return route.abort();
    const callback = new URL('/api/auth/callback/google', origin);
    callback.searchParams.set('state', state);
    callback.searchParams.set('code', 'frontend.' + challenge);
    await route.fulfill({ status: 302, headers: { location: callback.href } });
  });

  await page.goto(origin + '/sign-in');
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page).toHaveURL(origin + '/dashboard');

  // Enable Dropzone file selection while aborting uploads (no fake server persistence).
  await page.route(origin + '/api/v1/config/limits', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          revision: '1',
          limits: {
            maxPdfBytesPerRequest: 25_000_000,
            maxPdfFilesPerRequest: 10,
            maxPdfPagesPerRequest: 50,
            maxRecipientsPerRequest: 10,
            maxUploadedMarkBytes: 2_000_000,
          },
        },
      }),
    }),
  );
  await page.route(origin + '/api/v1/documents/uploads', (route) => route.abort('failed'));

  // Build genuine router-managed history: /dashboard -> /documents/new -> (Back btn) /dashboard.
  await enterUploadRoute(page);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(origin + '/dashboard');

  // Return via browser Back so /documents/new sits between genuine Back and Forward entries.
  await page.goBack();
  await expect(page).toHaveURL(origin + '/documents/new');
  await expect(page.getByRole('heading', { name: 'Add your documents' })).toBeVisible();
  const historyLength = await page.evaluate(() => window.history.length);

  const fileInput = page.locator('input[type=file]');
  await fileInput.setInputFiles({
    name: 'unsaved.pdf',
    mimeType: 'application/pdf',
    buffer: minimalPdf(),
  });
  await expect(page.getByRole('group', { name: 'unsaved.pdf' })).toContainText('Failed');

  // Browser Back must be blocked by useBlocker; Escape cancels and preserves pending work.
  await page.goBack();
  const dialog = page.getByRole('dialog', { name: 'Leave with unconfirmed changes?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('1 file failed or cancelled and not saved to the server.');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(origin + '/documents/new');
  await expect(page.getByRole('group', { name: 'unsaved.pdf' })).toBeVisible();

  // Browser Forward must also be blocked; Stay on page preserves work.
  await page.goForward();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Stay on page' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(origin + '/documents/new');
  await expect(page.getByRole('group', { name: 'unsaved.pdf' })).toBeVisible();

  // Confirmed discard on Forward follows the original Forward entry without pushing a new one.
  await page.goForward();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Discard & leave' }).click();
  await expect(page).toHaveURL(origin + '/dashboard');
  expect(await page.evaluate(() => window.history.length)).toBe(historyLength);

  // Return to /documents/new, attach another failed file, and verify Discard on Back follows Back.
  await page.goBack();
  await expect(page).toHaveURL(origin + '/documents/new');
  await fileInput.setInputFiles({
    name: 'unsaved-back.pdf',
    mimeType: 'application/pdf',
    buffer: minimalPdf(),
  });
  await expect(page.getByRole('group', { name: 'unsaved-back.pdf' })).toContainText('Failed');
  await page.goBack();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Discard & leave' }).click();
  await expect(page).toHaveURL(origin + '/dashboard');
  // Going Forward from the original Back entry must land back on /documents/new.
  await page.goForward();
  await expect(page).toHaveURL(origin + '/documents/new');

  // Verify Save & exit canonical label, dialog Stay focus return, and session-expiry redirect.
  const saveExit = page.getByRole('button', { name: 'Save & exit' });
  await fileInput.setInputFiles({
    name: 'expired.pdf',
    mimeType: 'application/pdf',
    buffer: minimalPdf(),
  });
  await expect(page.getByRole('group', { name: 'expired.pdf' })).toContainText('Failed');
  await saveExit.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Stay on page' }).click();
  await expect(dialog).toBeHidden();
  await expect(saveExit).toBeFocused();
  await expect(page.getByRole('group', { name: 'expired.pdf' })).toBeVisible();

  await page.route(origin + '/api/auth/get-session', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: null }),
    }),
  );
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page).toHaveURL(origin + '/sign-in');
});
