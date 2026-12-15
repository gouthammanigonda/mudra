import { expect, test } from '@playwright/test';

function fixturePdf(pages: number, rotated = false) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' +
      pages +
      ' /Kids [' +
      Array.from({ length: pages }, (_, i) => String(i + 3) + ' 0 R').join(' ') +
      '] >>',
    ...Array.from(
      { length: pages },
      (_, index) => rotated && index === 1
        ? '<< /Type /Page /Parent 2 0 R /MediaBox [-20 -30 280 370] /Rotate 90 >>'
        : '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] >>',
    ),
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

test('local PDF engine reads real page count, renders canvas and rejects invalid input', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=screens-local-pdf-engine--local-files');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({
    name: 'synthetic.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2),
  });
  await expect(page.getByRole('group', { name: 'synthetic.pdf' })).toContainText('2 pages');
  await expect(page.getByRole('img', { name: 'Rendered PDF page 1' })).toBeVisible();
  await expect(page.getByText('Rendering page…')).not.toBeVisible();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByRole('img', { name: 'Rendered PDF page 2' })).toBeVisible();
  await input.setInputFiles({
    name: 'invalid.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('not a PDF'),
  });
  await expect(page.getByText('A PDF was rejected or could not be opened.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'synthetic.pdf' })).toBeVisible();
});

test('real PDF journey preserves native coordinates across zoom and page movement', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'mixed-pages.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2, true),
  });
  await expect(page.getByRole('group', { name: 'mixed-pages.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('button', { name: 'Add recipient' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Taylor Example');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('taylor@example.invalid');
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await expect(page.getByRole('img', { name: 'Rendered PDF page 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Place field' }).click();
  const field = page.locator('[data-native-rect]');
  await expect(field).toHaveCount(1);
  const original = await field.getAttribute('data-native-rect');
  expect(JSON.parse(original!)).toEqual({ x: 30, y: 292, width: 120, height: 48 });
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(field).toHaveAttribute('data-native-rect', original!);
  await page.getByRole('combobox', { name: 'Move to page' }).selectOption({ label: 'Page 2' });
  const moved = await field.getAttribute('data-native-rect');
  expect(moved).not.toBe(original);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(field).toHaveAttribute('data-native-rect', original!);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(field).toHaveAttribute('data-native-rect', moved!);
  await page.getByRole('button', { name: 'Review configuration' }).click();
  await page.getByRole('button', { name: 'Continue to Send' }).click();
  await page.getByRole('textbox', { name: 'Document title' }).fill('Local agreement');
  await page.getByRole('button', { name: 'Send request', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm preview send' }).click();
  await expect(page.getByRole('heading', { name: 'Request sent — preview' })).toBeVisible();
});
