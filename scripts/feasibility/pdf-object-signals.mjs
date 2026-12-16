import { PDFArray, PDFDict, PDFName, PDFRef, PDFStream } from 'pdf-lib';

const actionNames = new Set([
  '/JavaScript', '/Launch', '/GoToR', '/GoToE', '/SubmitForm', '/ImportData',
  '/URI', '/Rendition', '/RichMediaExecute', '/Movie', '/Sound', '/Named',
  '/Thread', '/Hide', '/SetOCGState', '/Trans', '/GoTo3DView', '/ResetForm',
  '/GoTo', '/SetState', '/NOP',
]);
const unsupportedTypes = new Set(['/Filespec', '/EmbeddedFile']);
const unsupportedAnnotations = new Set([
  '/FileAttachment', '/RichMedia', '/3D', '/Movie', '/Sound', '/Screen',
]);
const signalKeys = [
  ['EmbeddedFiles', 'EMBEDDED_FILES'],
  ['EF', 'EMBEDDED_FILE_REFERENCE'],
  ['AF', 'ASSOCIATED_FILES'],
  ['AA', 'ADDITIONAL_ACTION'],
  ['OpenAction', 'OPEN_ACTION'],
  ['JS', 'SCRIPT_ENTRY'],
  ['XFA', 'XFA_FORM'],
  ['RichMediaContent', 'RICH_MEDIA_CONTENT'],
  ['RichMediaSettings', 'RICH_MEDIA_SETTINGS'],
  ['3DD', 'THREE_D_DATA'],
];

// Feasibility only: run inside the bounded parser process; parsing and enumeration
// allocate before this traversal. Absence of signals is not a safe-PDF verdict.
export function inspectObjectSignals(document, maxVisits) {
  if (!Number.isSafeInteger(maxVisits) || maxVisits < 1) {
    throw new RangeError('Invalid probe visit budget');
  }

  const signals = new Set();
  const seen = new Set();
  const pending = [];
  let visits = 0;
  let steps = 0;

  function charge() {
    if (steps >= maxVisits) throw new Error('PROBE_OBJECT_BUDGET');
    steps += 1;
  }

  function enqueue(object) {
    charge(); // Charge every edge, including aliases to an already visited object.
    if (!object || seen.has(object)) return;
    seen.add(object);
    pending.push(object);
  }

  function name(dict, key) {
    const value = dict.lookup(PDFName.of(key));
    return value instanceof PDFName ? value.toString() : null;
  }

  for (const [ref] of document.context.enumerateIndirectObjects()) enqueue(ref);

  while (pending.length > 0) {
    const object = pending.pop();
    visits += 1;

    if (object instanceof PDFRef) {
      const target = document.context.lookup(object);
      if (!target) throw new Error('PROBE_UNRESOLVED_REFERENCE');
      enqueue(target);
      continue;
    }
    if (object instanceof PDFStream) {
      if (object.dict.has(PDFName.of('F'))) signals.add('EXTERNAL_STREAM_FILE');
      enqueue(object.dict);
      continue;
    }
    if (object instanceof PDFArray) {
      for (let i = 0; i < object.size(); i++) enqueue(object.get(i));
      continue;
    }
    if (!(object instanceof PDFDict)) continue;

    const type = name(object, 'Type');
    const subtype = name(object, 'Subtype');
    const action = name(object, 'S');
    if (action && actionNames.has(action)) signals.add('ACTION:' + action);
    if (type === '/Action') signals.add('EXPLICIT_ACTION');
    if (unsupportedTypes.has(type)) signals.add('FILE_SPECIFICATION');
    if (unsupportedAnnotations.has(subtype)) signals.add('UNSUPPORTED_ANNOTATION');
    for (const [key, signal] of signalKeys) {
      if (object.has(PDFName.of(key))) signals.add(signal);
    }

    // /A also has non-action uses in PDF dictionaries. Flag an action-shaped
    // target, or an action slot on a recognized annotation, field or outline.
    if (object.has(PDFName.of('A'))) {
      const target = object.lookup(PDFName.of('A'));
      if ((target instanceof PDFDict && target.has(PDFName.of('S'))) ||
          type === '/Annot' || type === '/Outlines' ||
          object.has(PDFName.of('FT')) || object.has(PDFName.of('Title'))) {
        signals.add('ACTION_SLOT');
      }
    }
    for (const [, value] of object.entries()) enqueue(value);
  }

  return { signals: [...signals].sort(), visits, steps };
}
