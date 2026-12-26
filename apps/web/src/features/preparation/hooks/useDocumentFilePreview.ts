import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getDocumentFileContent, mapFileContentErrorMessage } from '../../../api/documents';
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

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/** Loads persisted PDF bytes via PDF-READ-01 without retaining binaries in QueryClient or storage. */
export function useDocumentFilePreview(target: ServerPreviewTarget | null) {
  const [state, setState] = useState<ServerPreviewState>({ kind: 'idle' });
  const [retryToken, setRetryToken] = useState(0);
  const resourceRef = useRef<OpenedLocalPdf | null>(null);
  const documentId = target?.documentId ?? null;
  const fileId = target?.fileId ?? null;
  const maxBytes = target?.maxBytes;
  const maxPages = target?.maxPages ?? 50;

  useEffect(() => {
    const closeActive = () => {
      const resource = resourceRef.current;
      resourceRef.current = null;
      if (resource) void resource.close().catch(() => undefined);
    };

    if (!documentId || !fileId) {
      closeActive();
      setState({ kind: 'idle' });
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    closeActive();
    setState({ kind: 'loading' });

    void (async () => {
      try {
        const bytes = await getDocumentFileContent({
          documentId,
          fileId,
          ...(maxBytes === undefined ? {} : { maxBytes }),
          signal: controller.signal,
        });
        if (cancelled || controller.signal.aborted) return;
        const { openServerPdf } = await import('../../../shared/pdf/localPdfEngine');
        if (cancelled || controller.signal.aborted) return;
        const opened = await openServerPdf(bytes, maxPages, controller.signal);
        if (cancelled || controller.signal.aborted) {
          await opened.close().catch(() => undefined);
          return;
        }
        resourceRef.current = opened;
        setState({ kind: 'ready', document: opened.document });
      } catch (error) {
        if (cancelled || controller.signal.aborted || isAbortError(error)) return;
        setState({ kind: 'error', message: mapFileContentErrorMessage(error) });
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      closeActive();
    };
  }, [documentId, fileId, maxBytes, maxPages, retryToken]);

  const retry = useCallback(() => setRetryToken((count) => count + 1), []);

  return { state, retry };
}
