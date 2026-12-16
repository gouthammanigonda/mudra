import { PDFArray, PDFDict, PDFName, PDFRef, PDFStream } from 'pdf-lib';

const actionNames = new Set([
  '/JavaScript',
  '/Launch',
  '/GoToR',
  '/GoToE',
  '/SubmitForm',
  '/ImportData',
  '/URI',
  '/Rendition',
  '/RichMediaExecute',
]);

// Feasibility-only structural signal collection. This is not a safe-PDF verdict.
// Inspect parsed objects without executing actions or decoding content streams.
export function inspectObjectSignals(document, maxVisits) {
  if (!Number.isSafeInteger(maxVisits) || maxVisits < 1) {
    throw new RangeError('Invalid probe visit budget');
  }

  const signals = new Set();
  const seen = new Set();
  const pending = [];
  let visits = 0;

  function enqueue(object) {
    if (!object || seen.has(object)) return;
    if (seen.size >= maxVisits) throw new Error('PROBE_OBJECT_BUDGET');
    seen.add(object);
    pending.push(object);
  }

  // Include indirect objects, not just the catalog; inspect indirect references explicitly.
  for (const [ref] of document.context.enumerateIndirectObjects()) enqueue(ref);

  while (pending.length > 0) {
    const object = pending.pop();
    visits += 1;

    if (object instanceof PDFRef) {
      enqueue(document.context.lookup(object));
      continue;
    }
    if (object instanceof PDFStream) {
      enqueue(object.dict);
      continue;
    }
    if (object instanceof PDFArray) {
      for (let i = 0; i < object.size(); i++) enqueue(object.get(i));
      continue;
    }
    if (!(object instanceof PDFDict)) continue;

    const action = object.lookup(PDFName.of('S'));
    if (action instanceof PDFName && actionNames.has(action.toString())) {
      signals.add('ACTION:' + action.toString());
    }
    if (object.has(PDFName.of('EmbeddedFiles'))) signals.add('EMBEDDED_FILES');
    if (object.has(PDFName.of('EF'))) signals.add('EMBEDDED_FILE_REFERENCE');
    if (object.has(PDFName.of('AA'))) signals.add('ADDITIONAL_ACTION');
    if (object.has(PDFName.of('OpenAction'))) signals.add('OPEN_ACTION');

    for (const [, value] of object.entries()) enqueue(value);
  }

  return { signals: [...signals].sort(), visits };
}
