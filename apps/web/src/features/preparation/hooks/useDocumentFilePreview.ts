import { useCallback, useEffect, useState } from 'react';
import { getDocumentFileContent, mapFileContentErrorMessage } from '../../../api/documents';
import {
  previewTargetKey,
  selectVisiblePreviewState,
  startPreviewLoad,
  type PreviewDependencies,
  type PreviewKeyedState,
  type ServerPreviewState,
  type ServerPreviewTarget,
} from './previewLifecycle';

export type { ServerPreviewState, ServerPreviewTarget };

const defaultDependencies: PreviewDependencies = {
  fetchBytes: (target, signal) =>
    getDocumentFileContent({
      documentId: target.documentId,
      fileId: target.fileId,
      ...(target.maxBytes === undefined ? {} : { maxBytes: target.maxBytes }),
      signal,
    }),
  openPdf: async (bytes, maxPages, signal) => {
    const { openServerPdf } = await import('../../../shared/pdf/localPdfEngine');
    signal.throwIfAborted();
    return openServerPdf(bytes, maxPages, signal);
  },
  mapError: mapFileContentErrorMessage,
};

/** Loads persisted PDF bytes via PDF-READ-01 without retaining binaries in QueryClient or storage. */
export function useDocumentFilePreview(target: ServerPreviewTarget | null) {
  const [entry, setEntry] = useState<PreviewKeyedState>({ key: null, state: { kind: 'idle' } });
  const [retryToken, setRetryToken] = useState(0);
  const documentId = target?.documentId ?? null;
  const fileId = target?.fileId ?? null;
  const maxBytes = target?.maxBytes;
  const maxPages = target?.maxPages ?? 50;
  const targetKey = previewTargetKey(
    documentId && fileId
      ? { documentId, fileId, ...(maxBytes === undefined ? {} : { maxBytes }), maxPages }
      : null,
    retryToken,
  );

  useEffect(() => {
    if (!targetKey || !documentId || !fileId) {
      setEntry({ key: null, state: { kind: 'idle' } });
      return;
    }
    return startPreviewLoad(
      targetKey,
      { documentId, fileId, ...(maxBytes === undefined ? {} : { maxBytes }), maxPages },
      defaultDependencies,
      setEntry,
    );
  }, [targetKey, documentId, fileId, maxBytes, maxPages]);

  const retry = useCallback(() => setRetryToken((count) => count + 1), []);
  // Key-match synchronously so stale documents never flash during the render before effect cleanup.
  const state = selectVisiblePreviewState(entry, targetKey);

  return { state, retry };
}
