import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { samplePageGeometry } from '../../../shared/pdf/pageGeometry';
import { RecipientViewer, type RecipientViewerState } from './RecipientViewer';

const noop = () => undefined;
function render(state: RecipientViewerState) {
  return renderToStaticMarkup(
    <RecipientViewer
      state={state}
      onRefresh={noop}
      onDownloadFinal={noop}
      onFirstDisplay={noop}
      onExit={noop}
    />,
  );
}
test('viewer gates final download and excludes edit or sign actions', () => {
  const base = {
    kind: 'ready' as const,
    versionKey: 'fixture',
    title: 'Private fixture title',
    document: { numPages: 1 } as PDFDocumentProxy,
    pages: [samplePageGeometry],
  };
  const original = render({
    ...base,
    content: { kind: 'original', documentStatus: 'Awaiting signatures' },
  });
  expect(original).not.toContain('Download finalized PDF');
  expect(original).not.toContain('Finish signing');
  expect(original).not.toContain('Edit field');
  expect(render({ ...base, content: { kind: 'final', canDownload: false } })).not.toContain(
    'Download finalized PDF',
  );
  expect(render({ ...base, content: { kind: 'final', canDownload: true } })).toContain(
    'Download finalized PDF',
  );
});
test('loading and error are safe and contain no protected title or download', () => {
  for (const kind of ['loading', 'error'] as const) {
    const html = render({ kind });
    expect(html).not.toContain('Private fixture title');
    expect(html).not.toContain('Download finalized PDF');
  }
});
