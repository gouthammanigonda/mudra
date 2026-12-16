import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument, PDFName, PDFNumber, PDFString, degrees } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { inspectObjectSignals } from './pdf-object-signals.mjs';

// Synthetic feasibility evidence only. Neither parser's recovery behavior is an acceptance policy.
async function withRenderer(bytes, inspect) {
  const task = getDocument({
    data: bytes.slice(),
    isEvalSupported: false,
    stopAtErrors: true,
    useSystemFonts: false,
  });
  try {
    return await inspect(await task.promise);
  } finally {
    await task.destroy();
  }
}

test('F-03: mixed native page boxes, rotations and UserUnit agree', async () => {
  const doc = await PDFDocument.create();
  const fixtures = [
    { media: [-30, -20, 400, 600], crop: [-10, 0, 350, 500], rotation: 0, unit: 1 },
    { media: [0, 0, 612, 792], crop: [20, 30, 560, 720], rotation: 90, unit: 2 },
    { media: [0, 0, 400, 500], crop: [-20, -10, 300, 400], rotation: 180, unit: 1 },
    { media: [0, 0, 300, 400], crop: [10, 10, 290, 390], rotation: 270, unit: 1 },
  ];
  for (const f of fixtures) {
    const page = doc.addPage([f.media[2], f.media[3]]);
    page.setMediaBox(...f.media);
    page.setCropBox(...f.crop);
    page.setRotation(degrees(f.rotation));
    page.node.set(PDFName.of('UserUnit'), PDFNumber.of(f.unit));
  }
  const bytes = await doc.save();
  const parsed = await PDFDocument.load(bytes, { throwOnInvalidObject: true });
  await withRenderer(bytes, async (renderer) => {
    assert.equal(parsed.getPageCount(), fixtures.length);
    assert.equal(renderer.numPages, fixtures.length);
    for (let i = 0; i < fixtures.length; i++) {
      const f = fixtures[i];
      const p = parsed.getPage(i);
      const rendered = await renderer.getPage(i + 1);
      const media = p.getMediaBox();
      const crop = p.getCropBox();
      assert.deepEqual([media.x, media.y, media.width, media.height], f.media);
      assert.deepEqual([crop.x, crop.y, crop.width, crop.height], f.crop);
      assert.equal(p.getRotation().angle, f.rotation);
      assert.equal(rendered.rotate, f.rotation);
      assert.equal(rendered.userUnit, f.unit);
      assert.deepEqual(rendered.view, [
        Math.max(media.x, crop.x),
        Math.max(media.y, crop.y),
        Math.min(media.x + media.width, crop.x + crop.width),
        Math.min(media.y + media.height, crop.y + crop.height),
      ]);
    }
  });
});

test('STOR-03: document JavaScript and attachment signals are observable', async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  doc.addJavaScript('SyntheticAction', 'void 0;');
  await doc.attach(new Uint8Array([65, 66, 67]), 'synthetic.txt', { mimeType: 'text/plain' });
  const bytes = await doc.save();
  const parsed = await PDFDocument.load(bytes, { throwOnInvalidObject: true });
  const names = parsed.catalog.lookup(PDFName.of('Names'));
  assert.ok(names.has(PDFName.of('JavaScript')));
  assert.ok(names.has(PDFName.of('EmbeddedFiles')));
  await withRenderer(bytes, async (renderer) => {
    assert.ok(Object.keys((await renderer.getJSActions()) ?? {}).length > 0);
    assert.ok(Object.keys((await renderer.getAttachments()) ?? {}).length > 0);
  });
});

test('STOR-03: a valid prefix alone does not supply a readable page tree', async () => {
  const bytes = new TextEncoder().encode('%PDF-1.7\n%%EOF\n');
  await assert.rejects(withRenderer(bytes, async (renderer) => {
    assert.ok(renderer.numPages > 0);
    await renderer.getPage(1);
  }));
  // Observe tolerant-parser behavior without treating repaired input as safe.
  let outcome;
  try {
    const parsed = await PDFDocument.load(bytes, { throwOnInvalidObject: true });
    outcome = 'loaded:' + parsed.getPageCount();
  } catch {
    outcome = 'rejected';
  }
  console.log('HEADER_ONLY_PDF_LIB_OUTCOME=' + outcome);
  assert.ok(outcome === 'rejected' || outcome === 'loaded:0');
});

test('STOR-03: actual password-protected PDF is rejected without a password', async () => {
  const encoded = await readFile(new URL('./fixtures/password-protected.b64', import.meta.url), 'utf8');
  const bytes = new Uint8Array(Buffer.from(encoded.trim(), 'base64'));
  await assert.rejects(PDFDocument.load(bytes, { throwOnInvalidObject: true }), /encrypted/i);
  await assert.rejects(
    withRenderer(bytes, async () => assert.fail('Encrypted input must not open')),
    (error) => error.name === 'PasswordException',
  );
});

test('STOR-03: benign existing text form is visible to both parsers', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 400]);
  const field = doc.getForm().createTextField('syntheticField');
  field.setText('Example only');
  field.addToPage(page, { x: 20, y: 30, width: 200, height: 30 });
  const bytes = await doc.save();
  const parsed = await PDFDocument.load(bytes, { throwOnInvalidObject: true });
  assert.equal(parsed.getForm().getTextField('syntheticField').getText(), 'Example only');
  await withRenderer(bytes, async (renderer) => {
    const page = await renderer.getPage(1);
    const annotations = await page.getAnnotations();
    assert.ok(annotations.some((entry) => entry.fieldName === 'syntheticField'));
    assert.equal(await renderer.hasJSActions(), false);
    assert.equal(await renderer.getAttachments(), null);
  });
});

test('STOR-03: indirect chained action signals are visible without execution', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  const context = doc.context;
  const script = context.register(context.obj({
    S: 'JavaScript',
    JS: PDFString.of('void 0;'),
  }));
  const first = context.register(context.obj({
    S: 'GoTo',
    D: [page.ref, 'Fit'],
    Next: script,
  }));
  doc.catalog.set(PDFName.of('OpenAction'), first);
  const bytes = await doc.save();
  const parsed = await PDFDocument.load(bytes, { throwOnInvalidObject: true });
  const result = inspectObjectSignals(parsed, 1000);
  assert.ok(result.signals.includes('OPEN_ACTION'));
  assert.ok(result.signals.includes('ACTION:/JavaScript'));
  assert.throws(() => inspectObjectSignals(parsed, 1), /PROBE_OBJECT_BUDGET/);
});

test('STOR-03: ordinary form is not automatically an unsafe-content signal', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  const field = doc.getForm().createTextField('ordinary');
  field.setText('Example');
  field.addToPage(page);
  const parsed = await PDFDocument.load(await doc.save(), { throwOnInvalidObject: true });
  assert.deepEqual(inspectObjectSignals(parsed, 1000).signals, []);
});

test('STOR-03: observe parser recovery after a corrupted cross-reference offset', async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  const original = Buffer.from(await doc.save({ useObjectStreams: false })).toString('latin1');
  const match = /startxref\s+(\d+)\s+%%EOF/.exec(original);
  assert.ok(match && Number(match[1]) > 0);
  const damaged = original.replace(/(startxref\s+)\d+(\s+%%EOF)/, (_match, prefix, suffix) => prefix + '0' + suffix);
  assert.notEqual(damaged, original);
  const bytes = new Uint8Array(Buffer.from(damaged, 'latin1'));
  const outcomes = {};
  try {
    const parsed = await PDFDocument.load(bytes, { throwOnInvalidObject: true });
    outcomes.pdfLib = 'loaded:' + parsed.getPageCount();
  } catch {
    outcomes.pdfLib = 'rejected';
  }
  try {
    outcomes.pdfJs = await withRenderer(bytes, async (renderer) => {
      await renderer.getPage(1);
      return 'loaded:' + renderer.numPages;
    });
  } catch {
    outcomes.pdfJs = 'rejected';
  }
  console.log('CORRUPT_XREF_OUTCOMES=' + JSON.stringify(outcomes));
  // A recovery success is an observation, never permission to accept damaged bytes.
  for (const value of Object.values(outcomes)) {
    assert.ok(value === 'rejected' || value.startsWith('loaded:'));
  }
});
