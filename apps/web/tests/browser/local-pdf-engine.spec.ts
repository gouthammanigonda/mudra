import { expect, test } from '@playwright/test';

function fixturePdf(pages: number, rotated = false) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' +
      pages +
      ' /Kids [' +
      Array.from({ length: pages }, (_, i) => String(i + 3) + ' 0 R').join(' ') +
      '] >>',
    ...Array.from({ length: pages }, (_, index) =>
      rotated && index === 1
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
  await page.getByRole('combobox', { name: 'Placement page' }).selectOption({ label: 'Page 2' });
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
  await label.press('Control+a');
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
  await page.getByRole('combobox', { name: 'Placement page' }).selectOption({ label: 'Page 2' });
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const review = page.getByRole('dialog', { name: 'Review configuration' });
  await expect(review.getByText('self-sign.pdf · 2 pages')).toBeVisible();
  await expect(review.getByText('Alex Morgan · Signer')).toBeVisible();
  await expect(review.getByRole('button', { name: 'Continue to Sign' })).toBeDisabled();
  await review.getByRole('textbox', { name: 'Document title' }).fill('Self-only example');
  await review.getByRole('button', { name: 'Continue to Sign' }).click();
  const signing = page.getByRole('region', { name: 'Local signing workspace' });
  await expect(signing).toBeVisible();
  await expect(signing.getByText('1 of 2 completed')).toBeVisible();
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
  const signingReview = page.getByRole('dialog', { name: 'Review signing' });
  await expect(signingReview.getByRole('button', { name: 'Finish local preview' })).toBeDisabled();
  await expect(signingReview.getByText('Required field is incomplete')).toBeVisible();
  await expect(signingReview.getByText('Taylor Example', { exact: true })).toBeVisible();
});

test('typed, drawn and uploaded marks require explicit apply and are scoped to this signing session', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/iframe.html?id=screens-connected-preparation--real-pdf');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'marks.pdf',
    mimeType: 'application/pdf',
    buffer: fixturePdf(2, true),
  });
  await expect(page.getByRole('group', { name: 'marks.pdf' })).toContainText('2 pages');
  await page.getByRole('button', { name: 'Add recipients' }).click();
  await page.getByRole('checkbox', { name: 'I am the signer' }).check();
  await page.getByRole('button', { name: 'Prepare PDFs' }).click();
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('combobox', { name: 'Placement page' }).selectOption({ label: 'Page 2' });
  await page.getByRole('button', { name: 'Place field' }).click();
  await page
    .getByRole('group', { name: 'Field types' })
    .getByRole('button', { name: 'Initials', exact: true })
    .click();
  await page.getByRole('button', { name: 'Place field' }).click();
  await page.getByRole('button', { name: 'Review configuration' }).click();
  const review = page.getByRole('dialog', { name: 'Review configuration' });
  await review.getByRole('textbox', { name: 'Document title' }).fill('Mark example');
  await review.getByRole('button', { name: 'Continue to Sign' }).click();
  const signing = page.getByRole('region', { name: 'Local signing workspace' });
  await signing.getByRole('button', { name: 'Create signature', exact: true }).click();
  let mark = page.getByRole('dialog', { name: 'Create signature' });
  await expect(mark.getByRole('button', { name: 'Apply to this field' })).toBeDisabled();
  await mark.getByRole('textbox', { name: 'Mark text' }).fill('Alex Example');
  await mark.getByRole('radio', { name: 'Blue', exact: true }).check();
  await expect(mark.getByRole('img', { name: 'Signature preview' })).toBeVisible();
  await mark
    .getByRole('button', { name: 'Apply to all empty matching fields (2)', exact: true })
    .click();
  await expect(
    mark.getByText(
      'Apply this signature to 2 empty matching fields? Existing marks will not change.',
    ),
  ).toBeVisible();
  await mark.getByRole('button', { name: 'Confirm apply to empty fields' }).click();
  await expect(signing.getByText('2 of 3 completed')).toBeVisible();
  const signatures = signing.locator('.mudra-sign-overlay img');
  const original = await signatures.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('src')),
  );
  expect(original).toHaveLength(2);
  expect(original[0]).toBe(original[1]);
  await signing.getByRole('button', { name: 'Edit signature', exact: true }).last().click();
  await mark.getByRole('tab', { name: 'Draw' }).click();
  const canvas = mark.locator('canvas');
  await expect(canvas).toHaveAttribute('data-draw-ready', 'true');
  await canvas.scrollIntoViewIfNeeded();
  await canvas.hover({ position: { x: 20, y: 45 } });
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 45);
  await page.mouse.down();
  await page.mouse.move(box.x + 65, box.y + 85, { steps: 8 });
  await page.mouse.move(box.x + 115, box.y + 32, { steps: 8 });
  await page.mouse.up();
  await expect(mark.getByRole('button', { name: 'Apply to this field' })).toBeEnabled();
  await mark.getByRole('button', { name: 'Apply to this field' }).click();
  const replaced = await signatures.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('src')),
  );
  expect(replaced.filter((src, i) => src !== original[i])).toHaveLength(1);
  await signing.getByRole('button', { name: /Initials · Page 2/ }).click();
  await signing.getByRole('button', { name: 'Create initials', exact: true }).click();
  mark = page.getByRole('dialog', { name: 'Create initials' });
  await expect(mark.getByRole('button', { name: 'Use existing mark' })).toHaveCount(0);
  await mark.getByRole('tab', { name: 'Upload' }).click();
  const fixture = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 40;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#224488';
    context.fillRect(10, 10, 60, 8);
    return canvas.toDataURL().split(',')[1]!;
  });
  await mark
    .locator('input[type=file]')
    .setInputFiles({
      name: 'invalid.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not an image'),
    });
  await expect(mark.getByText('Unsupported or oversized mark image.')).toBeVisible();
  await mark
    .locator('input[type=file]')
    .setInputFiles({
      name: 'mark.png',
      mimeType: 'image/png',
      buffer: Buffer.from(fixture, 'base64'),
    });
  await expect(mark.getByRole('button', { name: 'Apply to this field' })).toBeEnabled();
  await mark.getByRole('button', { name: 'Apply to this field' }).click();
  await expect(signing.getByText('3 of 3 completed')).toBeVisible();
  await page.getByRole('button', { name: 'Exit local signing' }).click();
  await page.getByRole('button', { name: 'Resume signing' }).click();
  await expect(signing.getByText('3 of 3 completed')).toBeVisible();
  await signing.getByRole('button', { name: 'Review signing', exact: true }).click();
  const finalReview = page.getByRole('dialog', { name: 'Review signing' });
  await expect(finalReview.getByRole('img')).toHaveCount(3);
  await expect(finalReview.getByRole('button', { name: 'Finish local preview' })).toBeEnabled();
  await finalReview.getByRole('button', { name: 'Finish local preview' }).click();
  await expect(page.getByRole('heading', { name: 'Local signing preview complete' })).toBeVisible();
  await expect(page.getByText('No signature was submitted and no final PDF was generated.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download final PDF' })).toHaveCount(0);
});
