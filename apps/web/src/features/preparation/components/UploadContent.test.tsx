import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { UploadContent } from './UploadContent';

const limits = {
  maxPdfBytesPerRequest: 25_000_000,
  maxPdfFilesPerRequest: 10,
  maxPdfPagesPerRequest: 50,
};

test('UploadContent respects isMoveAllowed at persisted/local partition boundaries', () => {
  const html = renderToStaticMarkup(
    <UploadContent
      limits={limits}
      items={[
        { id: 'srv-1', name: 'Confirmed.pdf', format: 'PDF', state: { kind: 'ready' } },
        { id: 'srv-2', name: 'Second.pdf', format: 'PDF', state: { kind: 'ready' } },
      ]}
      controls={{
        page: 1,
        pageCount: 1,
        zoom: 100,
        onPageChange: () => undefined,
        onZoomChange: () => undefined,
        onFit: () => undefined,
      }}
      preview={null}
      canContinue
      isMoveAllowed={(id, direction) => id === 'srv-2' && direction === 'up'}
      onFiles={() => undefined}
      onCancel={() => undefined}
      onRetry={() => undefined}
      onPreview={() => undefined}
      onRemove={() => undefined}
      onMove={() => undefined}
      onBack={() => undefined}
      onSaveExit={() => undefined}
      onContinue={() => undefined}
    />,
  );
  // 3 of the 4 move buttons (srv-1 up, srv-1 down, srv-2 down) must render disabled.
  const disabledMoveButtons = html.match(/<button[^>]*disabled=""[^>]*>.*?Move (up|down)/g) ?? [];
  expect(disabledMoveButtons).toHaveLength(3);
});
