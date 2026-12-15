import { expect, test } from '@playwright/test';

function fixturePdf(pages: number) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' +
      pages +
      ' /Kids [' +
      Array.from({ length: pages }, (_, i) => String(i + 3) + ' 0 R').join(' ') +
      '] >>',
    ...Array.from(
      { length: pages },
      () => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] >>',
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
