import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { inspectObjectSignals } from './pdf-object-signals.mjs';

async function parsed(setup) {
  const document = await PDFDocument.create();
  const page = document.addPage([300, 400]);
  await setup(document, page);
  return PDFDocument.load(await document.save(), { throwOnInvalidObject: true });
}

test('content gate observes indirect JavaScript, attachment and associated-file entries', async () => {
  const doc = await parsed(async (document) => {
    document.addJavaScript('Synthetic', 'void 0;');
    await document.attach(new Uint8Array([65]), 'synthetic.txt');
    document.catalog.set(PDFName.of('AF'), document.context.obj([]));
  });
  const { signals } = inspectObjectSignals(doc, 10000);
  for (const signal of ['ACTION:/JavaScript', 'EMBEDDED_FILES', 'ASSOCIATED_FILES']) {
    assert.ok(signals.includes(signal), signal);
  }
});

test('unknown explicit actions and annotation action slots are conservatively flagged', async () => {
  const doc = await parsed((document, page) => {
    const context = document.context;
    const action = context.register(context.obj({ Type: 'Action', S: 'SyntheticUnknownAction' }));
    const annotation = context.register(context.obj({
      Type: 'Annot', Subtype: 'Link', Rect: [10, 10, 20, 20], A: action,
    }));
    page.node.set(PDFName.of('Annots'), context.obj([annotation]));
  });
  const { signals } = inspectObjectSignals(doc, 10000);
  assert.ok(signals.includes('EXPLICIT_ACTION'));
  assert.ok(signals.includes('ACTION_SLOT'));
});

test('external URI and file-reference actions are flagged without following the reference', async () => {
  const doc = await parsed((document, page) => {
    const context = document.context;
    const action = context.register(context.obj({
      S: 'URI', URI: PDFString.of('https://example.invalid/synthetic'),
    }));
    const annotation = context.register(context.obj({
      Type: 'Annot', Subtype: 'Link', Rect: [10, 10, 20, 20], A: action,
    }));
    page.node.set(PDFName.of('Annots'), context.obj([annotation]));
  });
  assert.ok(inspectObjectSignals(doc, 10000).signals.includes('ACTION:/URI'));
});

test('ordinary text field and internal named destination without action remain unflagged', async () => {
  const doc = await parsed((document, page) => {
    const field = document.getForm().createTextField('ordinary');
    field.setText('Example');
    field.addToPage(page);
    const context = document.context;
    const annotation = context.register(context.obj({
      Type: 'Annot', Subtype: 'Link', Rect: [10, 10, 20, 20], Dest: [page.ref, 'Fit'],
    }));
    const annotations = page.node.lookup(PDFName.of('Annots'));
    annotations.push(annotation);
  });
  assert.deepEqual(inspectObjectSignals(doc, 10000).signals, []);
});

test('repeated reference edges exhaust the budget even with few unique objects', async () => {
  const doc = await parsed((document, page) => {
    document.catalog.set(PDFName.of('SyntheticAliases'),
      document.context.obj(Array.from({ length: 1000 }, () => page.ref)));
  });
  assert.throws(() => inspectObjectSignals(doc, 200), /PROBE_OBJECT_BUDGET/);
  const result = inspectObjectSignals(doc, 10000);
  assert.ok(result.steps > 1000);
  assert.ok(result.visits < result.steps);
});
