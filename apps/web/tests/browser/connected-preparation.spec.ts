import { expect, test } from '@playwright/test';

const route = '/iframe.html?id=screens-connected-preparation--';

test('connected preparation keeps the draft across four steps and completes locally', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(route + 'flow');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.getByRole('button', { name: 'Add inspected sample PDF' }).click();
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('button', { name: 'Add recipient' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Taylor Example');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('taylor@example.invalid');
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const review = page.getByRole('region', { name: 'Review configuration' });
  await expect(review.getByRole('button', { name: 'Continue to Send' })).toBeDisabled();
  await review.getByRole('button', { name: 'Back to editor' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  await expect(review.getByText('Local configuration checks passed.')).toBeVisible();
  await review.getByRole('button', { name: 'Continue to Send' }).click();
  await page.getByRole('textbox', { name: 'Document title' }).fill('Sample agreement');
  await page.getByRole('button', { name: 'Send request', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Confirm local send' });
  await confirm.getByRole('button', { name: 'Confirm preview send' }).click();
  await expect(page.getByRole('heading', { name: 'Request sent — preview' })).toBeVisible();
  await expect(page.getByText('No request was activated and no email was sent.')).toBeVisible();
});

test('configuration limits block local admission and missing configuration blocks continuation', async ({
  page,
}) => {
  await page.goto(route + 'tight-limits');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.getByRole('button', { name: 'Add inspected sample PDF' }).click();
  await page.getByRole('button', { name: 'Add inspected sample PDF' }).click();
  await expect(page.getByRole('status')).toHaveText('PDF file count limit exceeded.');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('button', { name: 'Add recipient' }).click();
  await expect(page.getByRole('button', { name: 'Add recipient' })).toBeDisabled();
  await page.goto(route + 'unavailable');
  await page.getByRole('button', { name: 'New document' }).click();
  await expect(page.getByRole('button', { name: 'Add recipients' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Browse files' })).toBeDisabled();
});
