import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { representativePdf } from './fixtures/representative-pdf';

async function selectAntOption(
  page: import('@playwright/test').Page,
  combobox: import('@playwright/test').Locator,
  label: string,
) {
  await combobox.click();
  await page.getByRole('option', { name: label, exact: true }).click();
  await expect(page.getByRole('option', { name: label, exact: true })).toBeHidden();
}

function fixturePdf(
  pages: number,
  rotated = false,
  options: { painted?: boolean; pageScript?: boolean } = {},
) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' +
      pages +
      ' /Kids [' +
      Array.from({ length: pages }, (_, i) => String(i + 3) + ' 0 R').join(' ') +
      '] >>',
    ...Array.from({ length: pages }, (_, index) => {
      const geometry =
        rotated && index === 1
          ? '/MediaBox [-20 -30 280 370] /Rotate 90'
          : '/MediaBox [0 0 300 400]';
      const contents = options.painted ? ' /Contents ' + (pages + 3) + ' 0 R' : '';
      const actions =
        options.pageScript && index === 0 ? ' /AA << /O << /S /JavaScript /JS (void 0) >> >>' : '';
      return '<< /Type /Page /Parent 2 0 R ' + geometry + contents + actions + ' >>';
    }),
  ];
  if (options.painted) {
    const drawing = '1 0 0 rg\n60 80 180 240 re f\n';
    objects.push('<< /Length ' + drawing.length + ' >>\nstream\n' + drawing + 'endstream');
  }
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

test('real PDF journey preserves native coordinates across zoom and page movement', async ({
  page,
}) => {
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
  const toolbar = page.getByRole('group', { name: 'PDF workspace controls' });
  const frame = page.locator('.mudra-pdf-frame');
  const canvas = page.getByRole('region', { name: 'Document pages', exact: true });
  const palette = page.getByRole('region', { name: 'Field palette and pages' });
  const inspector = page.getByRole('region', { name: 'Selected field properties' });
  await expect(frame).toHaveCSS('grid-template-columns', /216px .* 280px/);
  expect((await frame.boundingBox())!.width).toBeGreaterThan(1400);
  expect((await canvas.boundingBox())!.height).toBeGreaterThan(400);
  expect((await palette.boundingBox())!.x).toBeLessThan((await canvas.boundingBox())!.x);
  expect((await inspector.boundingBox())!.x).toBeGreaterThan((await canvas.boundingBox())!.x);
  await expect(page.getByText('mixed-pages.pdf · Page 1', { exact: true })).toBeVisible();
  await expect(page.getByText('mixed-pages.pdf · Page 2', { exact: true })).toBeAttached();
  await expect(inspector.getByRole('button', { name: 'Review configuration' })).toBeVisible();
  await expect(page.locator('.mudra-editor-desktop > footer')).toHaveCount(0);
  await expect(palette.locator('.mudra-field-palette')).toHaveCSS('grid-template-columns', /px$/);
  await expect(toolbar.getByRole('group', { name: 'History' })).toBeVisible();
  await expect(toolbar.getByRole('group', { name: 'Document zoom' })).toBeVisible();
  await expect(toolbar.getByRole('group', { name: 'Field editing' })).toBeVisible();
  const header = page.locator('.mudra-preparation-header');
  await expect(header.getByRole('navigation', { name: 'Preparation steps' })).toBeVisible();
  await expect(header.locator('.ant-steps-item')).toHaveCount(4);
  await page.getByRole('button', { name: 'Place field' }).click();
  const field = page.locator('[data-native-rect]');
  await expect(field).toHaveCount(1);
  const original = await field.getAttribute('data-native-rect');
  expect(JSON.parse(original!)).toEqual({ x: 30, y: 292, width: 120, height: 48 });
  await expect(inspector.locator('.mudra-local-dimensions')).toContainText('Width (pt)120');
  await expect(inspector.locator('.mudra-local-dimensions')).toContainText('Height (pt)48');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(field).toHaveAttribute('data-native-rect', original!);
  await toolbar.getByRole('button', { name: 'Fit page width' }).click();
  await expect(field).toHaveAttribute('data-native-rect', original!);
  // These two real fixture pages are 300 and 400pt wide; the wider page fits at the existing 150% cap.
  await expect(toolbar.getByRole('group', { name: 'Document zoom' })).toContainText('150%');
  await selectAntOption(page, page.getByRole('combobox', { name: 'Move to page' }), 'Page 2');
  const moved = await field.getAttribute('data-native-rect');
  expect(moved).not.toBe(original);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(field).toHaveAttribute('data-native-rect', original!);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(field).toHaveAttribute('data-native-rect', moved!);
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const reviewScreen = page.getByRole('region', { name: 'Review configuration' });
  await expect(reviewScreen.getByRole('heading', { name: 'Review field placement' })).toBeVisible();
  await expect(reviewScreen.getByRole('img', { name: 'Rendered PDF page 1' })).toBeVisible();
  await reviewScreen.getByRole('button', { name: 'Next review page' }).click();
  await expect(reviewScreen.getByRole('img', { name: 'Rendered PDF page 2' })).toBeVisible();
  await expect(reviewScreen.locator('[data-review-field]')).toHaveCount(1);
  await reviewScreen.getByRole('button', { name: 'Continue to Send' }).click();
  await page.getByRole('textbox', { name: 'Document title' }).fill('Local agreement');
  await page.getByRole('button', { name: 'Send request', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm preview send' }).click();
  await expect(page.getByRole('heading', { name: 'Request sent — preview' })).toBeVisible();
});

test('pointer drag and corner resize commit one native rectangle per gesture', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'gesture-pages.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2, true),
  });
  await expect(page.getByRole('group', { name: 'gesture-pages.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('button', { name: 'Add recipient' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Taylor Example');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('taylor@example.invalid');
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  const field = page.locator('[data-native-rect]');
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  const redo = page.getByRole('button', { name: 'Redo', exact: true });
  const original = (await field.getAttribute('data-native-rect'))!;
  await field.scrollIntoViewIfNeeded();
  async function dragAt(x: number, y: number, dx: number, dy: number) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 10 });
    await page.mouse.up();
  }
  const initial = (await field.boundingBox())!;
  await dragAt(initial.x + initial.width / 2, initial.y + initial.height / 2, 30, 20);
  await expect(field).not.toHaveAttribute('data-native-rect', original);
  const moved = (await field.getAttribute('data-native-rect'))!;
  await undo.click();
  await expect(field).toHaveAttribute('data-native-rect', original);
  await redo.click();
  await expect(field).toHaveAttribute('data-native-rect', moved);
  const handle = field.locator('.mudra-gesture-se');
  const corner = (await handle.boundingBox())!;
  await dragAt(corner.x + corner.width / 2, corner.y + corner.height / 2, 15, 15);
  await expect(field).not.toHaveAttribute('data-native-rect', moved);
  const resized = (await field.getAttribute('data-native-rect'))!;
  expect(JSON.parse(resized).width).toBeGreaterThan(JSON.parse(moved).width);
  expect(JSON.parse(resized).height).toBeGreaterThan(JSON.parse(moved).height);
  await undo.click();
  await expect(field).toHaveAttribute('data-native-rect', moved);
  await redo.click();
  await expect(field).toHaveAttribute('data-native-rect', resized);
  const box = (await field.boundingBox())!;
  await dragAt(box.x + box.width / 2, box.y + box.height / 2, -150, 0);
  await expect(field).toHaveAttribute('data-native-rect', resized);
  await expect(page.getByText('The field must remain inside a page.')).toBeVisible();
  await undo.click();
  await expect(field).toHaveAttribute('data-native-rect', moved);
});

test('pointer drag can transfer a field to a rotated page and undo restores source', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'cross-page.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2, true),
  });
  await expect(page.getByRole('group', { name: 'cross-page.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('button', { name: 'Add recipient' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Taylor Example');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('taylor@example.invalid');
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  const pages = page.locator('[data-preparation-page]');
  const field = page.locator('[data-native-rect]');
  await expect(pages).toHaveCount(2);
  const original = (await field.getAttribute('data-native-rect'))!;
  await field.scrollIntoViewIfNeeded();
  const box = (await field.boundingBox())!;
  const destination = (await pages.nth(1).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    destination.x + destination.width / 2,
    destination.y + destination.height / 2,
    { steps: 20 },
  );
  await page.mouse.up();
  await expect(pages.nth(1).locator('[data-native-rect]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(pages.first().locator('[data-native-rect]')).toHaveAttribute(
    'data-native-rect',
    original,
  );
});

test('multi-selection shortcuts batch changes and preserve form input behavior', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'keyboard.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2, true),
  });
  await expect(page.getByRole('group', { name: 'keyboard.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('button', { name: 'Add recipient' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Taylor Example');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('taylor@example.invalid');
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  await selectAntOption(page, page.getByRole('combobox', { name: 'Placement page' }), 'Page 2');
  await page.getByRole('button', { name: 'Place field' }).click();
  const editor = page.getByRole('region', { name: 'PDF field editor' });
  const fields = editor.locator('[data-native-rect]');
  const snapshot = () =>
    fields.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-native-rect')));
  const before = await snapshot();
  await editor.getByRole('checkbox', { name: 'Field 1 · Signature · Page 1' }).check();
  await expect(editor.getByText('2 fields selected', { exact: true })).toBeVisible();
  await editor.focus();
  await page.keyboard.press('ArrowRight');
  const moved = await snapshot();
  expect(moved).not.toEqual(before);
  await page.keyboard.press('Control+z');
  expect(await snapshot()).toEqual(before);
  await page.keyboard.press('Control+Shift+z');
  expect(await snapshot()).toEqual(moved);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(fields).toHaveCount(4);
  expect(
    new Set(
      await fields.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-field-id'))),
    ).size,
  ).toBe(4);
  await page.keyboard.press('Delete');
  await expect(fields).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(fields).toHaveCount(4);
  await page.keyboard.press('Control+z');
  await expect(fields).toHaveCount(2);
  await page.keyboard.press('Escape');
  await editor.getByRole('checkbox', { name: 'Field 1 · Signature · Page 1' }).check();
  const label = editor.getByRole('textbox', { name: 'Label', exact: true });
  await label.fill('Editable label');
  await label.press('ControlOrMeta+a');
  await label.press('Backspace');
  await expect(label).toHaveValue('');
  await expect(fields).toHaveCount(2);
});

test('palette drag places a field on a chosen page and invalid drops do not change history', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'palette.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2, true),
  });
  await expect(page.getByRole('group', { name: 'palette.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('button', { name: 'Add recipient' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Taylor Example');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('taylor@example.invalid');
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Pages', exact: true }).click();
  const navigation = page.getByRole('navigation', { name: 'Page navigation' });
  await navigation.getByRole('button', { name: 'Page 2', exact: true }).click();
  await expect(navigation.getByRole('button', { name: 'Page 2', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const pages = page.locator('[data-preparation-page]');
  const tile = page
    .getByRole('group', { name: 'Field types' })
    .getByRole('button', { name: 'Signature', exact: true });
  const bounds = (await pages.nth(1).boundingBox())!;
  const source = (await tile.boundingBox())!;
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, { steps: 18 });
  await page.mouse.up();
  const field = pages.nth(1).locator('[data-native-rect]');
  await expect(field).toHaveCount(1);
  await expect(page.locator('.mudra-palette-ghost')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(field).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(field).toHaveCount(1);
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(10, 10, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator('[data-native-rect]')).toHaveCount(1);
  await expect(page.getByText('Drop the field on a visible PDF page.')).toBeVisible();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('[data-native-rect]')).toHaveCount(0);
});

test('selected fields move and resize together as one history command', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'group.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(1),
  });
  await expect(page.getByRole('group', { name: 'group.pdf' })).toContainText('1 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('button', { name: 'Add recipient' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Taylor Example');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('taylor@example.invalid');
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  const editor = page.getByRole('region', { name: 'PDF field editor' });
  await editor.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowDown');
  await page.getByRole('button', { name: 'Place field' }).click();
  await editor.getByRole('checkbox', { name: 'Field 1 · Signature · Page 1' }).check();
  await expect(editor.getByText('2 fields selected', { exact: true })).toBeVisible();
  const fields = editor.locator('[data-native-rect]');
  const snapshot = () =>
    fields.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-native-rect')));
  const before = await snapshot();
  async function drag(x: number, y: number, dx: number, dy: number) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 10 });
    await page.mouse.up();
  }
  const box = (await fields.first().boundingBox())!;
  await drag(box.x + box.width / 2, box.y + box.height / 2, 18, 0);
  const moved = await snapshot();
  expect(moved[0]).not.toBe(before[0]);
  expect(moved[1]).not.toBe(before[1]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await snapshot()).toEqual(before);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await snapshot()).toEqual(moved);
  await expect(editor.getByText('2 fields selected', { exact: true })).toBeVisible();
  const corner = (await fields.first().locator('.mudra-gesture-se').boundingBox())!;
  await drag(corner.x + corner.width / 2, corner.y + corner.height / 2, 10, 10);
  const resized = await snapshot();
  for (let i = 0; i < 2; i++)
    expect(JSON.parse(resized[i]!).width).toBeGreaterThan(JSON.parse(moved[i]!).width);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await snapshot()).toEqual(moved);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'Prepare on a larger screen' })).toBeVisible();
  await expect(editor).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(editor).toBeVisible();
  expect(await snapshot()).toEqual(moved);
});

test('self-only review locks configuration and resumes own values without server submission', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'self-sign.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2, true),
  });
  await expect(page.getByRole('group', { name: 'self-sign.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('checkbox', { name: 'I am the signer' }).check();
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  const palette = page.getByRole('group', { name: 'Field types' });
  await palette.getByRole('button', { name: 'Name', exact: true }).click();
  await selectAntOption(page, page.getByRole('combobox', { name: 'Placement page' }), 'Page 2');
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const review = page.getByRole('region', { name: 'Review configuration' });
  await expect(review.getByText('self-sign.pdf · 2 pages')).toBeVisible();
  await expect(review.getByText('Alex Morgan · Signer')).toBeVisible();
  await expect(review.getByRole('button', { name: 'Continue to Sign' })).toBeDisabled();
  await review.getByRole('textbox', { name: 'Document title' }).fill('Self-only example');
  await review.getByRole('button', { name: 'Continue to Sign' }).click();
  const signing = page.getByRole('region', { name: 'Local signing workspace' });
  await expect(signing).toBeVisible();
  await expect(signing.getByRole('heading', { name: 'Your fields' })).toBeVisible();
  await expect(signing.getByText('1 of 2 completed')).toBeVisible();
  await expect(
    signing.getByText('Configuration locked in this preview. No server activation or submission.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to preparation' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Send request', exact: true })).toHaveCount(0);
  await expect(
    signing.getByRole('button', { name: 'Create signature', exact: true }),
  ).toBeVisible();
  await signing.getByRole('button', { name: /Name · Page 2/ }).click();
  const name = signing.getByRole('textbox', { name: 'Name', exact: true });
  await expect(name).toHaveValue('Alex Morgan');
  await name.fill('Taylor Example');
  await page.getByRole('button', { name: 'Exit local signing' }).click();
  await page.getByRole('button', { name: 'Resume signing' }).click();
  await signing.getByRole('button', { name: /Name · Page 2/ }).click();
  await expect(name).toHaveValue('Taylor Example');
  await signing.getByRole('button', { name: 'Review signing', exact: true }).click();
  const signingReview = page.getByRole('region', { name: 'Review signing' });
  await expect(signingReview.getByRole('button', { name: 'Finish signing' })).toBeDisabled();
  await expect(signingReview.getByText('Required field is incomplete')).toBeVisible();
  await expect(signingReview.getByText('Taylor Example', { exact: true })).toBeVisible();
});

test('duplicate content requires confirmation and counts as a separate file', async ({ page }) => {
  await page.goto('/iframe.html?id=screens-local-pdf-engine--local-files');
  const input = page.locator('input[type=file]');
  const buffer = fixturePdf(2);
  await input.setInputFiles({ name: 'original.pdf', mimeType: 'application/pdf', buffer });
  await expect(page.getByRole('group', { name: 'original.pdf' })).toBeVisible();
  await input.setInputFiles({ name: 'skipped.pdf', mimeType: 'application/pdf', buffer });
  const dialog = page.getByRole('dialog', { name: 'Duplicate PDF' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/skipped.pdf has the same contents/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Skip duplicate' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('group', { name: 'skipped.pdf' })).toHaveCount(0);
  await expect(page.getByText(/Accepted: 1 files · .* · 2 pages/)).toBeVisible();
  await input.setInputFiles({ name: 'second.pdf', mimeType: 'application/pdf', buffer });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Add another copy' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('group', { name: 'second.pdf' })).toContainText('2 pages');
  await expect(page.getByText(/Accepted: 2 files · .* · 4 pages/)).toBeVisible();
});

test('local PDF canvas renders actual synthetic drawing content', async ({ page }) => {
  await page.goto('/iframe.html?id=screens-local-pdf-engine--local-files');
  await page.locator('input[type=file]').setInputFiles({
    name: 'painted.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(1, false, { painted: true }),
  });
  const canvas = page.getByRole('img', { name: 'Rendered PDF page 1' });
  await expect(canvas).toBeVisible();
  await expect
    .poll(() =>
      canvas.evaluate((element: HTMLCanvasElement) => {
        const context = element.getContext('2d')!;
        return Array.from(
          context.getImageData(Math.floor(element.width / 2), Math.floor(element.height / 2), 1, 1)
            .data,
        );
      }),
    )
    .toEqual([255, 0, 0, 255]);
  await expect(page.getByText('Rendering page…')).not.toBeVisible();
});

test('invalid PDF page actions and malformed PDFs preserve admitted files', async ({ page }) => {
  await page.goto('/iframe.html?id=screens-local-pdf-engine--local-files');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({
    name: 'valid.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2),
  });
  await expect(page.getByRole('group', { name: 'valid.pdf' })).toBeVisible();
  await input.setInputFiles({
    name: 'scripted.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(1, false, { pageScript: true }),
  });
  await expect(page.getByText('A PDF was rejected or could not be opened.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'scripted.pdf' })).toHaveCount(0);
  await input.setInputFiles({
    name: 'malformed.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\ninvalid objects\n%%EOF\n'),
  });
  await expect(page.getByText('A PDF was rejected or could not be opened.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'malformed.pdf' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'valid.pdf' })).toBeVisible();
  await expect(page.getByText(/Accepted: 1 files · .* · 2 pages/)).toBeVisible();
});

test('PDF page quota is inclusive and rejected files do not consume remaining pages', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=screens-local-pdf-engine--local-files');
  const input = page.locator('input[type=file]');
  await input.setInputFiles([
    { name: 'forty-nine.pdf', mimeType: 'application/pdf', buffer: fixturePdf(49) },
    { name: 'over-limit.pdf', mimeType: 'application/pdf', buffer: fixturePdf(2) },
    { name: 'last-page.pdf', mimeType: 'application/pdf', buffer: fixturePdf(1) },
  ]);
  await expect(page.getByRole('group', { name: 'forty-nine.pdf' })).toContainText('49 pages');
  await expect(page.getByRole('group', { name: 'last-page.pdf' })).toContainText('1 pages');
  await expect(page.getByRole('group', { name: 'over-limit.pdf' })).toHaveCount(0);
  await expect(page.getByText(/Accepted: 2 files · .* · 50 pages/)).toBeVisible();
  await expect(page.getByText('A PDF was rejected or could not be opened.')).toBeVisible();
  await input.setInputFiles({
    name: 'extra.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(1, false, { painted: true }),
  });
  await expect(page.getByText('A PDF was rejected or could not be opened.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'extra.pdf' })).toHaveCount(0);
  await expect(page.getByText(/Accepted: 2 files · .* · 50 pages/)).toBeVisible();
});

test('rapid preview zoom changes settle on the latest actual PDF rendering', async ({ page }) => {
  await page.goto('/iframe.html?id=screens-local-pdf-engine--local-files');
  await page.locator('input[type=file]').setInputFiles({
    name: 'zoom.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2, false, { painted: true }),
  });
  await expect(page.getByRole('group', { name: 'zoom.pdf' })).toContainText('2 pages');
  const controls = page.getByRole('group', { name: 'Preview controls' });
  await controls.getByRole('button', { name: 'Zoom in' }).click();
  await controls.getByRole('button', { name: 'Zoom out' }).click();
  await controls.getByRole('button', { name: 'Next page' }).click();
  await controls.getByRole('button', { name: 'Zoom in' }).click();
  await expect(controls).toContainText('125%');
  await expect(controls).toContainText('Page 2 / 2');
  const canvas = page.getByRole('img', { name: 'Rendered PDF page 2' });
  await expect(canvas).toBeVisible();
  await expect
    .poll(() =>
      canvas.evaluate((element: HTMLCanvasElement) => {
        const context = element.getContext('2d')!;
        return Array.from(
          context.getImageData(Math.floor(element.width / 2), Math.floor(element.height / 2), 1, 1)
            .data,
        );
      }),
    )
    .toEqual([255, 0, 0, 255]);
  await expect(page.getByText('Page could not be rendered.')).toHaveCount(0);
});

test('offscreen PDF canvases unload and restore without shifting native fields', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'many-pages.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(12, false, { painted: true }),
  });
  await expect(page.getByRole('group', { name: 'many-pages.pdf' })).toContainText('12 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('button', { name: 'Add recipient' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Taylor Example');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('taylor@example.invalid');
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  const pages = page.locator('[data-preparation-page]');
  await expect(pages).toHaveCount(12);
  const first = pages.first();
  const last = pages.last();
  const field = first.locator('[data-native-rect]');
  const original = (await field.getAttribute('data-native-rect'))!;
  const dimensions = await first.evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return { width, height };
  });
  await expect(first.locator('canvas')).toBeVisible();
  await last.scrollIntoViewIfNeeded();
  await expect(last.locator('canvas')).toBeVisible();
  await expect(first.locator('canvas')).toHaveCount(0);
  await expect(field).toHaveAttribute('data-native-rect', original);
  expect(
    await first.evaluate((element) => {
      const { width, height } = element.getBoundingClientRect();
      return { width, height };
    }),
  ).toEqual(dimensions);
  await first.scrollIntoViewIfNeeded();
  await expect(first.locator('canvas')).toBeVisible();
  await expect(last.locator('canvas')).toHaveCount(0);
  await expect(field).toHaveAttribute('data-native-rect', original);
  await expect(page.getByText('Page could not be rendered.')).toHaveCount(0);
});

test('password-protected and silently openable encrypted PDFs are rejected', async ({ page }) => {
  await page.goto('/iframe.html?id=screens-local-pdf-engine--local-files');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({
    name: 'valid-original.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2),
  });
  await expect(page.getByRole('group', { name: 'valid-original.pdf' })).toBeVisible();
  for (const name of ['password-protected.pdf', 'owner-encrypted.pdf']) {
    await input.setInputFiles({
      name,
      mimeType: 'application/pdf',
      buffer: readFileSync(new URL('./fixtures/pdf/' + name, import.meta.url)),
    });
    await expect(page.getByText('A PDF was rejected or could not be opened.')).toBeVisible();
    await expect(page.getByRole('group', { name })).toHaveCount(0);
    await expect(page.getByText(/Accepted: 1 files · .* · 2 pages/)).toBeVisible();
  }
  await input.setInputFiles({
    name: 'valid-after-rejection.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(1, false, { painted: true }),
  });
  await expect(page.getByRole('group', { name: 'valid-after-rejection.pdf' })).toBeVisible();
  await expect(page.getByText(/Accepted: 2 files · .* · 3 pages/)).toBeVisible();
});

test('maximum-page editor retains nearby canvases rather than rendering every page', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'maximum-pages.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(50, true, { painted: true }),
  });
  await expect(page.getByRole('group', { name: 'maximum-pages.pdf' })).toContainText('50 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('button', { name: 'Add recipient' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Taylor Example');
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('taylor@example.invalid');
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  const pages = page.locator('[data-preparation-page]');
  await expect(pages).toHaveCount(50);
  const snapshots = [];
  for (const index of [0, 24, 49, 0]) {
    const target = pages.nth(index);
    await target.scrollIntoViewIfNeeded();
    await expect(target.locator('canvas')).toBeVisible();
    await expect(target.getByText('Rendering page…')).toHaveCount(0);
    await expect(pages.nth(index === 0 ? 49 : 0).locator('canvas')).toHaveCount(0);
    const canvases = await pages.locator('canvas').evaluateAll((nodes) =>
      nodes.map((node) => {
        const canvas = node as HTMLCanvasElement;
        return { width: canvas.width, height: canvas.height };
      }),
    );
    expect(canvases.length).toBeGreaterThan(0);
    expect(canvases.length).toBeLessThan(50);
    expect(
      canvases.every(
        ({ width, height }) =>
          width > 0 && height > 0 && width <= 2048 && height <= 2048 && width * height <= 4_000_000,
      ),
    ).toBe(true);
    snapshots.push({
      page: index + 1,
      mountedCanvases: canvases.length,
      pixelBackingBytesEstimate: canvases.reduce((sum, c) => sum + c.width * c.height * 4, 0),
    });
  }
  await testInfo.attach('pdf-canvas-profile', {
    body: JSON.stringify(snapshots, null, 2),
    contentType: 'application/json',
  });
  console.log('PDF_CANVAS_PROFILE ' + JSON.stringify(snapshots));
  await expect(page.getByText('Page could not be rendered.')).toHaveCount(0);
});

test('typed signature and initials apply separately and cancelled edits preserve applied marks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'typed-marks.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2),
  });
  await expect(page.getByRole('group', { name: 'typed-marks.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('checkbox', { name: 'I am the signer' }).check();
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  await page
    .getByRole('group', { name: 'Field types' })
    .getByRole('button', { name: 'Initials', exact: true })
    .click();
  await selectAntOption(page, page.getByRole('combobox', { name: 'Placement page' }), 'Page 2');
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const review = page.getByRole('region', { name: 'Review configuration' });
  await review.getByRole('textbox', { name: 'Document title' }).fill('Typed marks example');
  await review.getByRole('button', { name: 'Continue to Sign' }).click();
  const signing = page.getByRole('region', { name: 'Local signing workspace' });
  await signing.getByRole('button', { name: 'Create signature', exact: true }).click();
  const signature = page.getByRole('dialog', { name: 'Create signature' });
  await expect(signature.getByRole('button', { name: 'Apply to this field' })).toBeDisabled();
  await signature.getByRole('textbox', { name: 'Mark text' }).fill('Taylor Example');
  await expect(
    signature.getByRole('radiogroup', { name: 'Signature style' }).getByRole('radio'),
  ).toHaveCount(3);
  await signature.getByRole('radio', { name: 'Dancing Script' }).check();
  await signature.getByRole('radio', { name: 'Blue' }).check();
  const preview = signature
    .getByRole('group', { name: 'Mark preview' })
    .getByText('Taylor Example');
  await expect(preview).toHaveCSS('color', 'rgb(23, 74, 153)');
  await expect(preview).toHaveCSS('font-family', /Dancing Script/);
  const loaded = await page.evaluate(async () => {
    const fonts = await document.fonts.load('600 24px "Dancing Script"', 'Taylor Example');
    return fonts.length > 0 && fonts.every((font) => font.status === 'loaded');
  });
  expect(loaded).toBe(true);
  await signature.getByRole('button', { name: 'Apply to this field' }).click();
  await expect(signing.getByText('1 of 2 completed')).toBeVisible();
  await signing.getByRole('button', { name: 'Edit signature', exact: true }).click();
  await signature.getByRole('button', { name: 'Clear' }).click();
  await signature.getByRole('button', { name: 'Cancel' }).click();
  await expect(signing.getByText('1 of 2 completed')).toBeVisible();
  await signing.getByRole('button', { name: /Initials · Page 2/ }).click();
  await signing.getByRole('button', { name: 'Create initials', exact: true }).click();
  const initials = page.getByRole('dialog', { name: 'Create initials' });
  await expect(initials.getByRole('textbox', { name: 'Mark text' })).toHaveValue('');
  await expect(initials.getByRole('button', { name: 'Use existing mark' })).toHaveCount(0);
  await initials.getByRole('textbox', { name: 'Mark text' }).fill('TE');
  await initials.getByRole('button', { name: 'Apply to this field' }).click();
  await expect(signing.getByText('2 of 2 completed')).toBeVisible();
  await page.getByRole('button', { name: 'Exit local signing' }).click();
  await page.getByRole('button', { name: 'Resume signing' }).click();
  await expect(signing.getByText('2 of 2 completed')).toBeVisible();
  await signing.getByRole('button', { name: 'Review signing', exact: true }).click();
  const finalReview = page.getByRole('region', { name: 'Review signing' });
  await expect(finalReview.getByText('Taylor Example', { exact: true })).toBeVisible();
  await expect(finalReview.getByText('TE', { exact: true })).toBeVisible();
  await expect(finalReview.getByRole('button', { name: 'Finish signing' })).toBeDisabled();
});

test('drawn marks require visible strokes and survive cancelled clearing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'drawn-mark.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(1),
  });
  await expect(page.getByRole('group', { name: 'drawn-mark.pdf' })).toContainText('1 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('checkbox', { name: 'I am the signer' }).check();
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const configuration = page.getByRole('region', { name: 'Review configuration' });
  await configuration.getByRole('textbox', { name: 'Document title' }).fill('Drawn mark example');
  await configuration.getByRole('button', { name: 'Continue to Sign' }).click();
  const signing = page.getByRole('region', { name: 'Local signing workspace' });
  await signing.getByRole('button', { name: 'Create signature', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create signature' });
  await dialog.getByRole('tab', { name: 'Draw' }).click();
  const apply = dialog.getByRole('button', { name: 'Apply to this field' });
  await expect(apply).toBeDisabled();
  await dialog.getByRole('radio', { name: 'Blue' }).check();
  const canvas = dialog.locator('canvas[aria-label="Draw your mark"]');
  await expect(canvas).toBeVisible();
  // Radio selection can scroll the modal; ensure the actual drawing target is reachable.
  await canvas.scrollIntoViewIfNeeded();
  await expect(canvas).toBeInViewport({ ratio: 0.95 });
  await expect
    .poll(() =>
      canvas.evaluate((element: HTMLCanvasElement) => {
        const rect = element.getBoundingClientRect();
        return (
          element.width > 100 &&
          Math.abs(rect.width - element.width) < 2 &&
          document.elementFromPoint(rect.left + 20, rect.top + 40) === element
        );
      }),
    )
    .toBe(true);
  const bounds = (await canvas.boundingBox())!;
  await page.mouse.move(bounds.x + 20, bounds.y + 40);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 65, bounds.y + 75, { steps: 10 });
  await page.mouse.move(bounds.x + 100, bounds.y + 25, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(() =>
      canvas.evaluate((element: HTMLCanvasElement) => {
        const pixels = element
          .getContext('2d')!
          .getImageData(0, 0, element.width, element.height).data;
        return pixels.some((value, index) => index % 4 === 3 && value > 0);
      }),
    )
    .toBe(true);
  await expect(apply).toBeEnabled();
  const preview = dialog.getByRole('img', { name: 'Drawn signature' });
  await expect(preview).toBeVisible();
  const image = await preview.getAttribute('src');
  expect(image).toMatch(/^data:image\/png;base64,/);
  await apply.click();
  await expect(signing.getByText('1 of 1 completed')).toBeVisible();
  await signing.getByRole('button', { name: 'Edit signature', exact: true }).click();
  await expect(dialog.getByRole('tab', { name: 'Draw' })).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.getByRole('img', { name: 'Drawn signature' })).toHaveAttribute('src', image!);
  await dialog.getByRole('button', { name: 'Clear' }).click();
  await expect(apply).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(signing.getByText('1 of 1 completed')).toBeVisible();
  await page.getByRole('button', { name: 'Exit local signing' }).click();
  await page.getByRole('button', { name: 'Resume signing' }).click();
  await signing.getByRole('button', { name: 'Review signing', exact: true }).click();
  const review = page.getByRole('region', { name: 'Review signing' });
  await expect(review.getByRole('img', { name: 'Drawn signature' })).toHaveAttribute('src', image!);
  await expect(review.getByRole('button', { name: 'Finish signing' })).toBeDisabled();
});

test('uploaded PNG and JPEG marks require decoded visible content and explicit application', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'uploaded-marks.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2),
  });
  await expect(page.getByRole('group', { name: 'uploaded-marks.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('checkbox', { name: 'I am the signer' }).check();
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  await page
    .getByRole('group', { name: 'Field types' })
    .getByRole('button', { name: 'Initials', exact: true })
    .click();
  await selectAntOption(page, page.getByRole('combobox', { name: 'Placement page' }), 'Page 2');
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const configuration = page.getByRole('region', { name: 'Review configuration' });
  await configuration
    .getByRole('textbox', { name: 'Document title' })
    .fill('Uploaded marks example');
  await configuration.getByRole('button', { name: 'Continue to Sign' }).click();

  const fixture = async (mime: 'image/png' | 'image/jpeg', blank = false) => {
    const url = await page.evaluate(
      ({ mime, blank }) => {
        const canvas = document.createElement('canvas');
        canvas.width = 100;
        canvas.height = 50;
        const context = canvas.getContext('2d')!;
        if (mime === 'image/jpeg') {
          context.fillStyle = '#fff';
          context.fillRect(0, 0, 100, 50);
        }
        if (!blank) {
          context.fillStyle = '#bb4422';
          context.fillRect(10, 10, 80, 12);
        }
        return canvas.toDataURL(mime);
      },
      { mime, blank },
    );
    return Buffer.from(url.split(',')[1]!, 'base64');
  };
  const signing = page.getByRole('region', { name: 'Local signing workspace' });
  await signing.getByRole('button', { name: 'Create signature', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create signature' });
  await dialog.getByRole('tab', { name: 'Upload' }).click();
  const apply = dialog.getByRole('button', { name: 'Apply to this field' });
  const input = dialog.locator('input[type=file]');
  await expect(apply).toBeDisabled();
  await input.setInputFiles({
    name: 'blank.png',
    mimeType: 'image/png',
    buffer: await fixture('image/png', true),
  });
  await expect(dialog.getByText('Choose an image containing a visible mark.')).toBeVisible();
  await expect(apply).toBeDisabled();
  await input.setInputFiles({
    name: 'fake.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  });
  await expect(dialog.getByText('Choose a PNG or JPEG image.')).toBeVisible();
  await expect(apply).toBeDisabled();
  await input.setInputFiles({
    name: 'oversize.png',
    mimeType: 'image/png',
    buffer: Buffer.alloc(2_000_001),
  });
  await expect(dialog.getByText('Choose an image no larger than 2 MB.')).toBeVisible();
  await expect(apply).toBeDisabled();
  await input.setInputFiles({
    name: 'mark.png',
    mimeType: 'image/png',
    buffer: await fixture('image/png'),
  });
  await expect(apply).toBeEnabled();
  const png = dialog.getByRole('img', { name: 'Uploaded signature' });
  await expect(png).toBeVisible();
  await expect
    .poll(() =>
      png.evaluate((image: HTMLImageElement) => {
        if (!image.complete || !image.naturalWidth) return [];
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        return [
          ...context.getImageData(20, 15, 1, 1).data,
          ...context.getImageData(0, 0, 1, 1).data,
        ];
      }),
    )
    .toEqual([187, 68, 34, 255, 0, 0, 0, 0]);
  await expect(signing.getByText('0 of 2 completed')).toBeVisible();
  await apply.click();
  await expect(signing.getByText('1 of 2 completed')).toBeVisible();

  await signing.getByRole('button', { name: /Initials · Page 2/ }).click();
  await signing.getByRole('button', { name: 'Create initials', exact: true }).click();
  const initials = page.getByRole('dialog', { name: 'Create initials' });
  await initials.getByRole('tab', { name: 'Upload' }).click();
  await initials.locator('input[type=file]').setInputFiles({
    name: 'initials.jpg',
    mimeType: 'image/jpeg',
    buffer: await fixture('image/jpeg'),
  });
  await expect(initials.getByRole('img', { name: 'Uploaded initials' })).toHaveAttribute(
    'src',
    /^data:image\/jpeg;base64,/,
  );
  await initials.getByRole('button', { name: 'Apply to this field' }).click();
  await expect(signing.getByText('2 of 2 completed')).toBeVisible();
  await page.getByRole('button', { name: 'Exit local signing' }).click();
  await page.getByRole('button', { name: 'Resume signing' }).click();
  await signing.getByRole('button', { name: 'Review signing', exact: true }).click();
  const review = page.getByRole('region', { name: 'Review signing' });
  await expect(review.getByRole('img', { name: 'Uploaded signature' })).toBeVisible();
  await expect(review.getByRole('img', { name: 'Uploaded initials' })).toBeVisible();
  await expect(review.getByRole('button', { name: 'Finish signing' })).toBeDisabled();
});

test('bulk application confirms empty same-kind targets and preserves existing marks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'bulk-marks.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(4),
  });
  await expect(page.getByRole('group', { name: 'bulk-marks.pdf' })).toContainText('4 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('checkbox', { name: 'I am the signer' }).check();
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  const placement = page.getByRole('combobox', { name: 'Placement page' });
  for (const number of [1, 2, 3]) {
    await selectAntOption(page, placement, 'Page ' + number);
    await page.getByRole('button', { name: 'Place field' }).click();
  }
  await page
    .getByRole('group', { name: 'Field types' })
    .getByRole('button', { name: 'Initials', exact: true })
    .click();
  await selectAntOption(page, placement, 'Page 4');
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const configuration = page.getByRole('region', { name: 'Review configuration' });
  await configuration.getByRole('textbox', { name: 'Document title' }).fill('Bulk mark example');
  await configuration.getByRole('button', { name: 'Continue to Sign' }).click();
  const signing = page.getByRole('region', { name: 'Local signing workspace' });
  await signing.getByRole('button', { name: 'Create signature', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create signature' });
  await dialog.getByRole('textbox', { name: 'Mark text' }).fill('Original mark');
  await dialog.getByRole('button', { name: 'Apply to this field' }).click();
  await expect(signing.getByText('1 of 4 completed')).toBeVisible();
  await signing.getByRole('button', { name: /Signature · Page 2/ }).click();
  await signing.getByRole('button', { name: 'Create signature', exact: true }).click();
  await dialog.getByRole('button', { name: 'Use existing mark' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Mark text' })).toHaveValue('Original mark');
  await dialog.getByRole('textbox', { name: 'Mark text' }).fill('Bulk mark');
  const all = dialog.getByRole('button', { name: 'Apply to all empty matching fields (2)' });
  await all.click();
  await expect(
    dialog.getByText('Apply this signature to 2 empty matching fields?', { exact: false }),
  ).toBeVisible();
  await expect(signing.getByText('1 of 4 completed')).toBeVisible();
  await dialog.getByRole('button', { name: 'Back to mark' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Mark text' })).toHaveValue('Bulk mark');
  await all.click();
  await dialog.getByRole('button', { name: 'Confirm bulk apply' }).click();
  await expect(signing.getByText('3 of 4 completed')).toBeVisible();
  await signing.getByRole('button', { name: 'Review signing', exact: true }).click();
  const review = page.getByRole('region', { name: 'Review signing' });
  await expect(review.getByText('Original mark', { exact: true })).toHaveCount(1);
  await expect(review.getByText('Bulk mark', { exact: true })).toHaveCount(2);
  await expect(review.getByText('Required field is incomplete')).toHaveCount(1);
  await expect(review.getByRole('button', { name: 'Finish signing' })).toBeDisabled();
});

test('self-only review completes explicitly without real signing submission', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'local-review.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2),
  });
  await expect(page.getByRole('group', { name: 'local-review.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('checkbox', { name: 'I am the signer' }).check();
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const configuration = page.getByRole('region', { name: 'Review configuration' });
  await configuration.getByRole('textbox', { name: 'Document title' }).fill('Local review example');
  await configuration.getByRole('button', { name: 'Continue to Sign' }).click();
  const signing = page.getByRole('region', { name: 'Local signing workspace' });
  await signing.getByRole('button', { name: 'Review signing', exact: true }).click();
  const review = page.getByRole('region', { name: 'Review signing' });
  await expect(page.getByRole('heading', { name: 'Review before finishing' })).toBeVisible();
  await expect(signing.getByRole('img', { name: 'Rendered PDF page 1' })).toBeVisible();
  await expect(signing.locator('.mudra-sign-overlay button')).toHaveCount(0);
  await expect(review.getByRole('button', { name: 'Complete local review' })).toBeDisabled();
  await expect(review.getByRole('button', { name: 'Finish signing' })).toBeDisabled();
  await review.getByRole('button', { name: 'Edit Signature' }).click();
  await signing.getByRole('button', { name: 'Create signature', exact: true }).click();
  const mark = page.getByRole('dialog', { name: 'Create signature' });
  await mark.getByRole('textbox', { name: 'Mark text' }).fill('Review example');
  await mark.getByRole('button', { name: 'Apply to this field' }).click();
  await expect(signing.getByText('1 of 1 completed')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Local signing review complete' })).toHaveCount(0);
  await signing.getByRole('button', { name: 'Review signing', exact: true }).click();
  await expect(review.getByText('Local field checks passed')).toBeVisible();
  await expect(review.getByRole('button', { name: 'Finish signing' })).toBeDisabled();
  await review.getByRole('button', { name: 'Complete local review' }).click();
  await expect(page.getByRole('heading', { name: 'Local signing review complete' })).toBeVisible();
  await expect(
    page.getByText(
      'Local values passed validation. No signature was submitted and no final PDF was created.',
    ),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to documents' }).click();
  await expect(page.getByRole('button', { name: 'Resume signing' })).toBeDisabled();
  await page.getByRole('button', { name: 'New document' }).click();
  await expect(page.getByRole('group', { name: 'local-review.pdf' })).toHaveCount(0);
});

test('narrow signing supports real touch initials, draft recoloring, resize and keyboard alternative', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'mobile-signing.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2, true),
  });
  await expect(page.getByRole('group', { name: 'mobile-signing.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('checkbox', { name: 'I am the signer' }).check();
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  await page
    .getByRole('group', { name: 'Field types' })
    .getByRole('button', { name: 'Initials', exact: true })
    .click();
  await selectAntOption(page, page.getByRole('combobox', { name: 'Placement page' }), 'Page 2');
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const configuration = page.getByRole('region', { name: 'Review configuration' });
  await configuration
    .getByRole('textbox', { name: 'Document title' })
    .fill('Touch signing example');
  await configuration.getByRole('button', { name: 'Continue to Sign' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const signing = page.getByRole('region', { name: 'Local signing workspace' });
  await signing.getByRole('button', { name: /Initials · Page 2/ }).click();
  await signing.getByRole('button', { name: 'Create initials', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create initials' });
  await dialog.getByRole('tab', { name: 'Draw' }).click();
  await dialog.getByRole('radio', { name: 'Blue' }).check();
  const canvas = dialog.locator('canvas[aria-label="Draw your mark"]');
  await canvas.scrollIntoViewIfNeeded();
  await expect(canvas).toBeInViewport({ ratio: 0.95 });
  await expect
    .poll(() =>
      canvas.evaluate((element: HTMLCanvasElement) => {
        const rect = element.getBoundingClientRect();
        return (
          element.width > 100 &&
          Math.abs(rect.width - element.width) < 2 &&
          rect.left >= 0 &&
          rect.right <= innerWidth &&
          document.elementFromPoint(rect.left + 20, rect.top + 40) === element
        );
      }),
    )
    .toBe(true);
  const box = (await canvas.boundingBox())!;
  const touches = (x: number, y: number) => [{ x: box.x + x, y: box.y + y, id: 1, force: 0.6 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches(20, 40) });
  for (const [x, y] of [
    [30, 60],
    [40, 80],
    [50, 60],
    [60, 40],
    [70, 25],
    [80, 50],
  ] as const) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touches(x, y) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const apply = dialog.getByRole('button', { name: 'Apply to this field' });
  await expect(apply).toBeEnabled();
  const preview = dialog
    .getByRole('group', { name: 'Mark preview' })
    .getByRole('img', { name: 'Drawn initials' });
  const inkPixels = () =>
    preview.evaluate((image: HTMLImageElement) => {
      if (!image.complete || !image.naturalWidth) return null;
      const buffer = document.createElement('canvas');
      buffer.width = image.naturalWidth;
      buffer.height = image.naturalHeight;
      const ctx = buffer.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0, 0, buffer.width, buffer.height).data;
      const colors = new Set<string>();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 255) colors.add(data.slice(i, i + 3).join(','));
      }
      return [...colors].sort();
    });
  await expect.poll(inkPixels).toEqual(['23,74,153']);
  const blue = await preview.getAttribute('src');
  await page.setViewportSize({ width: 430, height: 844 });
  await expect
    .poll(() =>
      canvas.evaluate(
        (element: HTMLCanvasElement) =>
          Math.abs(element.getBoundingClientRect().width - element.width) < 2,
      ),
    )
    .toBe(true);
  await expect(preview).toHaveAttribute('src', blue!);
  await dialog.getByRole('radio', { name: 'Black' }).check();
  await expect.poll(inkPixels).toEqual(['32,32,32']);
  await apply.click();
  await expect(signing.getByText('1 of 2 completed')).toBeVisible();
  await signing.getByRole('button', { name: /Signature · Page 1/ }).click();
  await signing.getByRole('button', { name: 'Create signature', exact: true }).click();
  const signature = page.getByRole('dialog', { name: 'Create signature' });
  const type = signature.getByRole('tab', { name: 'Type' });
  await type.focus();
  await type.press('ArrowRight');
  await expect(signature.getByRole('tab', { name: 'Draw' })).toBeFocused();
  await signature.getByRole('tab', { name: 'Draw' }).press('ArrowLeft');
  await expect(type).toBeFocused();
  await signature.getByRole('textbox', { name: 'Mark text' }).fill('Touch example');
  await signature.getByRole('button', { name: 'Apply to this field' }).press('Enter');
  await expect(signing.getByText('2 of 2 completed')).toBeVisible();
  await signing.getByRole('button', { name: 'Review signing', exact: true }).click();
  const review = page.getByRole('region', { name: 'Review signing' });
  await expect(review.getByRole('img', { name: 'Drawn initials' })).toBeVisible();
  await expect(review.getByText('Touch example', { exact: true })).toBeVisible();
  await expect(review.getByRole('button', { name: 'Finish signing' })).toBeDisabled();
  await expect(review.getByRole('button', { name: 'Complete local review' })).toBeEnabled();
  await cdp.detach();
});

test('signing upload reflects the injected runtime limit rather than a hardcoded default', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--tight-limits');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.getByRole('button', { name: 'Add inspected sample PDF' }).click();
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('checkbox', { name: 'I am the signer' }).check();
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const configuration = page.getByRole('region', { name: 'Review configuration' });
  await configuration.getByRole('textbox', { name: 'Document title' }).fill('Small policy fixture');
  await configuration.getByRole('button', { name: 'Continue to Sign' }).click();
  await page
    .getByRole('region', { name: 'Local signing workspace' })
    .getByRole('button', { name: 'Create signature', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Create signature' });
  await dialog.getByRole('tab', { name: 'Upload' }).click();
  await expect(dialog.getByText('PNG or JPEG · maximum 128 bytes')).toBeVisible();
  await dialog
    .locator('input[type=file]')
    .setInputFiles({ name: 'oversize.png', mimeType: 'image/png', buffer: Buffer.alloc(129) });
  await expect(dialog.getByText('Choose an image no larger than 128 bytes.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Apply to this field' })).toBeDisabled();
});

test('cropped and rotated UserUnit pages preserve static annotation and AcroForm appearances', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-local-pdf-engine--local-files');
  const buffer = representativePdf();
  // Independently rendered synthetic fixture; do not silently change its expected pixels.
  expect(createHash('sha256').update(buffer).digest('hex')).toBe(
    '89997d1b11e8fa26f46dfcb9200ee59f96dc57aefbb13032879bed9dd04d2c04',
  );
  await page.locator('input[type=file]').setInputFiles({
    name: 'representative-fidelity.pdf',
    mimeType: 'application/pdf',
    buffer,
  });
  await expect(page.getByRole('group', { name: 'representative-fidelity.pdf' })).toContainText(
    '4 pages',
  );
  // Relative centers in the unrotated crop, derived from the authored native rectangles.
  const points = [
    [0.2, 5 / 6],
    [0.5, 0.6],
    [0.8, 0.3],
  ];
  for (let index = 0; index < 4; index++) {
    if (index) await page.getByRole('button', { name: 'Next page' }).click();
    const canvas = page.getByRole('img', { name: 'Rendered PDF page ' + (index + 1) });
    await expect(canvas).toBeVisible();
    const rotated = points.map(([x, y]) => {
      const px = x!;
      const py = y!;
      return [
        [px, py],
        [1 - py, px],
        [1 - px, 1 - py],
        [py, 1 - px],
      ][index]!;
    });
    await expect
      .poll(() =>
        canvas.evaluate((element: HTMLCanvasElement, centers) => {
          const ctx = element.getContext('2d');
          if (!ctx || !element.width || !element.height) return null;
          return {
            width: element.width,
            height: element.height,
            pixels: centers.map(([x, y]) => [
              ...ctx.getImageData(
                Math.floor(x! * element.width),
                Math.floor(y! * element.height),
                1,
                1,
              ).data,
            ]),
          };
        }, rotated),
      )
      .toEqual({
        width: index % 2 ? 450 : 300,
        height: index % 2 ? 300 : 450,
        pixels: [
          [255, 0, 0, 255],
          [0, 255, 0, 255],
          [0, 0, 255, 255],
        ],
      });
    // PDF-origin widgets are rendered, never editable controls in Mudra's canvas preview.
    await expect(
      page.locator(
        '.mudra-local-pdf-canvas input, .mudra-local-pdf-canvas a, .mudra-local-pdf-canvas iframe',
      ),
    ).toHaveCount(0);
  }
});

test('native placement respects an inset crop and UserUnit on rotated pages', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'crop-placement.pdf',
    mimeType: 'application/pdf',
    buffer: representativePdf(),
  });
  await expect(page.getByRole('group', { name: 'crop-placement.pdf' })).toContainText('4 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('checkbox', { name: 'I am the signer' }).check();
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  const field = page.locator('[data-native-rect]');
  const original = (await field.getAttribute('data-native-rect'))!;
  expect(JSON.parse(original)).toEqual({ x: 60, y: 269, width: 80, height: 36 });
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(field).toHaveAttribute('data-native-rect', original);
  await selectAntOption(page, page.getByRole('combobox', { name: 'Move to page' }), 'Page 2');
  const moved = JSON.parse((await field.getAttribute('data-native-rect'))!);
  expect(moved.x).toBeGreaterThanOrEqual(40);
  expect(moved.y).toBeGreaterThanOrEqual(50);
  expect(moved.x + moved.width).toBeLessThanOrEqual(240);
  expect(moved.y + moved.height).toBeLessThanOrEqual(350);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(field).toHaveAttribute('data-native-rect', original);
});
