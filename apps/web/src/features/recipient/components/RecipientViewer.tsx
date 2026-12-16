import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PageGeometry } from '../../../shared/pdf/pageGeometry';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { ReadOnlyPreview } from '../../../shared/pdf/ReadOnlyPreview';
import {
  Button,
  Card,
  LoadingState,
  Notice,
  StatusIndicator,
  Typography,
} from '../../../shared/ui';
import './recipient-access.scss';
import './recipient-viewer.scss';

type Content =
  | {
      kind: 'original';
      documentStatus:
        | 'Awaiting signatures'
        | 'Partially signed'
        | 'Finalizing'
        | 'Finalization failed';
    }
  | { kind: 'final'; canDownload: boolean };

export type RecipientViewerState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | {
      kind: 'ready';
      versionKey: string;
      title: string;
      content: Content;
      document: PDFDocumentProxy;
      pages: readonly PageGeometry[];
    };

type Props = {
  state: RecipientViewerState;
  onRefresh: () => void;
  onDownloadFinal: () => void;
  onFirstDisplay: () => void;
  onExit: () => void;
};

function ViewerDocument({
  state,
  onRefresh,
  onDownloadFinal,
  onFirstDisplay,
  onExit,
}: Omit<Props, 'state'> & { state: Extract<RecipientViewerState, { kind: 'ready' }> }) {
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [thumbnails, setThumbnails] = useState(false);
  const [availableWidth, setAvailableWidth] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const displayed = useRef(false);
  const geometry = state.pages[page - 1];
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setAvailableWidth(element.clientWidth));
    observer.observe(element);
    setAvailableWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    frame.current?.scrollTo({ top: 0, left: 0 });
  }, [page]);
  const reportDisplayed = useCallback(() => {
    if (!displayed.current) {
      displayed.current = true;
      onFirstDisplay();
    }
  }, [onFirstDisplay]);

  const final = state.content.kind === 'final';
  const canDownload = state.content.kind === 'final' && state.content.canDownload;
  const status = state.content.kind === 'final' ? 'Completed' : state.content.documentStatus;
  const fitZoom =
    geometry && availableWidth > 0
      ? Math.min(1, availableWidth / Math.min(640, geometry.width)) * zoom
      : zoom;
  const valid =
    state.pages.length > 0 && state.pages.length === state.document.numPages && Boolean(geometry);
  return (
    <div className="mudra-recipient-access">
      <header className="mudra-recipient-head mudra-viewer-head">
        <div className="mudra-recipient-brand">
          <span className="mudra-recipient-wordmark">
            mudra<span>.</span>
          </span>
          <span className="mudra-viewer-head-title">
            <Typography as="span" role="body">
              {state.title}
            </Typography>
          </span>
        </div>
        <div className="mudra-viewer-head-actions">
          <StatusIndicator
            label={final ? 'Final document' : 'Read-only viewer'}
            tone={final ? 'success' : 'info'}
          />
          <Button label="Exit" variant="secondary" onClick={onExit} />
        </div>
      </header>
      <main className="mudra-viewer-layout">
        <section className="mudra-viewer-document" aria-label="Read-only PDF">
          <div className="mudra-viewer-tools">
            <Button
              label={thumbnails ? 'Hide page thumbnails' : 'Show page thumbnails'}
              variant="secondary"
              aria-expanded={thumbnails}
              onClick={() => setThumbnails((value) => !value)}
            />
          </div>
          {valid ? (
            <div
              className={
                thumbnails
                  ? 'mudra-viewer-canvas-layout mudra-viewer-canvas-layout--expanded'
                  : 'mudra-viewer-canvas-layout'
              }
            >
              {thumbnails && (
                <nav className="mudra-viewer-thumbnails" aria-label="Page thumbnails">
                  {state.pages.map((item, index) => (
                    <button
                      type="button"
                      key={index}
                      aria-label={'Go to page ' + (index + 1)}
                      aria-current={page === index + 1 ? 'page' : undefined}
                      onClick={() => setPage(index + 1)}
                    >
                      <LocalPdfCanvas
                        document={state.document}
                        pageNumber={index + 1}
                        zoom={Math.min(100, (96 / Math.min(640, item.width)) * 100)}
                        geometry={item}
                      />
                      <span>Page {index + 1}</span>
                    </button>
                  ))}
                </nav>
              )}
              <ReadOnlyPreview
                compact
                controls={{
                  page,
                  pageCount: state.pages.length,
                  zoom,
                  onPageChange: setPage,
                  onZoomChange: setZoom,
                  onFit: () => setZoom(100),
                }}
              >
                <div
                  className="mudra-viewer-page-frame"
                  ref={frame}
                  role="region"
                  aria-label="Scrollable PDF page"
                  tabIndex={0}
                >
                  {geometry && (
                    <LocalPdfCanvas
                      key={page}
                      document={state.document}
                      pageNumber={page}
                      zoom={fitZoom}
                      geometry={geometry}
                      allowRetry
                      onDisplayed={reportDisplayed}
                    />
                  )}
                </div>
              </ReadOnlyPreview>
            </div>
          ) : (
            <Notice
              tone="error"
              title="Document could not be rendered"
              message="Try refreshing the document status."
            />
          )}
        </section>
        <Card title="Document status">
          <div className="mudra-viewer-status">
            <StatusIndicator label={status} tone={final ? 'success' : 'info'} />
            <Typography as="h2" role="card-title">
              {state.title}
            </Typography>
            <p>Read-only access. You can review the document but cannot edit or sign here.</p>
            {canDownload ? (
              <Button label="Download finalized PDF" onClick={onDownloadFinal} />
            ) : (
              <Notice
                tone="info"
                title="Final download unavailable"
                message={
                  final
                    ? 'Final download access is not available.'
                    : 'The finalized PDF will be available once all signers finish and you have authorized final access.'
                }
              />
            )}
            <Button label="Refresh status" variant="secondary" onClick={onRefresh} />
          </div>
        </Card>
      </main>
    </div>
  );
}

/** UI-021. Caller supplies an authorized original or final resource and owns its disposal.
 * Original preview has no overlay, edit, sign, or download API. */
export function RecipientViewer({ state, ...actions }: Props) {
  if (state.kind === 'ready')
    return <ViewerDocument key={state.versionKey} state={state} {...actions} />;
  return (
    <div className="mudra-recipient-access">
      <main className="mudra-recipient-main">
        <section className="mudra-recipient-card" aria-label="Document viewer">
          <Typography as="h1" role="page-title">
            Document viewer
          </Typography>
          {state.kind === 'loading' ? (
            <LoadingState label="Loading document…" />
          ) : (
            <>
              <Notice
                tone="error"
                title="Document could not be loaded"
                message="Try again to confirm access and load the document."
              />
              <Button label="Retry document" onClick={actions.onRefresh} />
            </>
          )}
          <Button label="Exit" variant="secondary" onClick={actions.onExit} />
        </section>
      </main>
    </div>
  );
}
