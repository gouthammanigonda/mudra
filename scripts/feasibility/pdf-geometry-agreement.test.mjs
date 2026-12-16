import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument, PDFName, PDFNumber, degrees } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { verifyPageGeometry } from '../../apps/server/dist/domains/documents/page-geometry.js';

// Synthetic feasibility only: no QPDF execution, user uploads, or production parser.
const unitKey = PDFName.of('UserUnit');
function corners(box) {
  return [box.x, box.y, box.x + box.width, box.y + box.height];
}

async function observations(document) {
  const bytes = await document.save();
  const parsed = await PDFDocument.load(bytes.slice(), { throwOnInvalidObject: true });
  const native = parsed.getPages().map((page) => {
    const value = page.node.lookup(unitKey);
    assert.ok(value === undefined || value instanceof PDFNumber);
    return {
      media: corners(page.getMediaBox()),
      crop: corners(page.getCropBox()),
      rotation: page.getRotation().angle,
      userUnit: value === undefined ? 1 : value.asNumber(),
    };
  });
  const task = getDocument({
    data: bytes.slice(),
    isEvalSupported: false,
    stopAtErrors: true,
    useSystemFonts: false,
  });
  try {
    const rendered = await task.promise;
    const views = [];
    for (let i = 1; i <= rendered.numPages; i++) {
      const page = await rendered.getPage(i);
      views.push({ visible: [...page.view], rotation: page.rotate, userUnit: page.userUnit });
      page.cleanup();
    }
    return { native, views };
  } finally {
    await task.destroy();
  }
}

test('compiled geometry gate accepts actual parser agreement for mixed rotations and fractional native origins', async () => {
  const doc = await PDFDocument.create();
  for (const angle of [0, 90, 180, 270]) {
    const page = doc.addPage([300, 400]);
    page.setMediaBox(-20.125, -10.25, 300.5, 400.75);
    page.setCropBox(-30, 10.125, 200.25, 300.5);
    page.setRotation(degrees(angle));
    page.node.set(unitKey, PDFNumber.of(2));
  }
  const { native, views } = await observations(doc);
  assert.equal(native.length, 4);
  assert.equal(views.length, 4);
  assert.deepEqual(native[0].media, [-20.125, -10.25, 280.375, 390.5]);
  assert.deepEqual(native[0].crop, [-30, 10.125, 170.25, 310.625]);
  assert.deepEqual(views[0].visible, [-20.125, 10.125, 170.25, 310.625]);
  assert.deepEqual(views.map((page) => page.rotation), [0, 90, 180, 270]);
  assert.ok(native.every((page) => page.userUnit === 2));
  assert.deepEqual(verifyPageGeometry(native, views, 4), { kind: 'verified', pageCount: 4 });
  assert.deepEqual(verifyPageGeometry(native, views, 3), { kind: 'rejected', reason: 'PAGE_COUNT' });
  assert.deepEqual(verifyPageGeometry(native, views.slice(0, 3), 4), {
    kind: 'rejected', reason: 'PARSER_DISAGREEMENT',
  });
});

test('actual inherited media, crop and rotation agree; local override and default UserUnit remain distinct', async () => {
  const doc = await PDFDocument.create();
  const inherited = doc.addPage([300, 400]);
  const local = doc.addPage([500, 600]);
  const parent = inherited.node.Parent();
  assert.ok(parent);
  for (const [key, value] of [
    ['MediaBox', doc.context.obj([-20, -10, 280, 390])],
    ['CropBox', doc.context.obj([0, 10, 260, 370])],
    ['Rotate', PDFNumber.of(90)],
  ]) {
    parent.set(PDFName.of(key), value);
    inherited.node.delete(PDFName.of(key));
  }
  local.setMediaBox(0, 0, 500, 600);
  local.setCropBox(5, 10, 490, 580);
  local.setRotation(degrees(0));
  const { native, views } = await observations(doc);
  assert.deepEqual(native[0], {
    media: [-20, -10, 280, 390], crop: [0, 10, 260, 370], rotation: 90, userUnit: 1,
  });
  assert.deepEqual(views[0], { visible: [0, 10, 260, 370], rotation: 90, userUnit: 1 });
  assert.deepEqual(native[1], {
    media: [0, 0, 500, 600], crop: [5, 10, 495, 590], rotation: 0, userUnit: 1,
  });
  assert.deepEqual(verifyPageGeometry(native, views, 2), { kind: 'verified', pageCount: 2 });
});

test('compiled gate rejects actual disjoint crop geometry even if renderer supplies a fallback view', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 400]);
  page.setCropBox(500, 500, 50, 50);
  const { native, views } = await observations(doc);
  assert.deepEqual(native[0].crop, [500, 500, 550, 550]);
  assert.deepEqual(verifyPageGeometry(native, views, 1), {
    kind: 'rejected', reason: 'INVALID_GEOMETRY',
  });
});
