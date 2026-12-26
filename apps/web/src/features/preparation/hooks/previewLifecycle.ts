import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { OpenedLocalPdf } from '../../../shared/pdf/localPdfEngine';

export type ServerPreviewTarget = {
  documentId: string;
  fileId: string;
  maxBytes?: number;
  maxPages: number;
};

export type ServerPreviewState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; document: PDFDocumentProxy }
  | { kind: 'error'; message: string };

export type PreviewKeyedState = {
  key: string | null;
  state: ServerPreviewState;
};

export type PreviewDependencies = {
  fetchBytes: (
    target: ServerPreviewTarget,
    signal: AbortSignal,
  ) => Promise<Uint8Array<ArrayBuffer>>;
  openPdf: (
    bytes: Uint8Array<ArrayBuffer>,
    maxPages: number,
    signal: AbortSignal,
  ) => Promise<OpenedLocalPdf>;
  mapError: (error: unknown) => string;
};

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function previewTargetKey(
  target: ServerPreviewTarget | null,
  retryToken: number,
): string | null {
  if (!target) return null;
  return `${target.documentId}:${target.fileId}:${target.maxBytes ?? ''}:${target.maxPages}:${retryToken}`;
}

/** Synchronously prevents exposing a previous file's proxy before effect cleanup runs. */
export function selectVisiblePreviewState(
  entry: PreviewKeyedState,
  targetKey: string | null,
): ServerPreviewState {
  if (targetKey === null) return { kind: 'idle' };
  return entry.key === targetKey ? entry.state : { kind: 'loading' };
}

/** Starts one cancellable preview load with single-flight resource disposal. */
export function startPreviewLoad(
  key: string,
  target: ServerPreviewTarget,
  deps: PreviewDependencies,
  onState: (next: PreviewKeyedState) => void,
): () => void {
  const controller = new AbortController();
  let cancelled = false;
  let ownedResource: OpenedLocalPdf | null = null;
  let closed = false;

  const closeOwned = () => {
    if (closed || !ownedResource) return;
    closed = true;
    const resource = ownedResource;
    ownedResource = null;
    void resource.close().catch(() => undefined);
  };

  onState({ key, state: { kind: 'loading' } });

  void (async () => {
    try {
      const bytes = await deps.fetchBytes(target, controller.signal);
      if (cancelled || controller.signal.aborted) return;
      const opened = await deps.openPdf(bytes, target.maxPages, controller.signal);
      if (cancelled || controller.signal.aborted) {
        await opened.close().catch(() => undefined);
        return;
      }
      ownedResource = opened;
      onState({ key, state: { kind: 'ready', document: opened.document } });
    } catch (error) {
      if (cancelled || controller.signal.aborted || isAbortError(error)) return;
      onState({ key, state: { kind: 'error', message: deps.mapError(error) } });
    }
  })();

  return () => {
    cancelled = true;
    controller.abort();
    closeOwned();
  };
}
