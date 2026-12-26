import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

import { pageGeometry, type PageGeometry } from './pageGeometry';

GlobalWorkerOptions.workerSrc = workerUrl;

export type OpenedLocalPdf = {
  document: PDFDocumentProxy;
  digest: string;
  pages: readonly PageGeometry[];
  close: () => Promise<void>;
};

async function openPdfBytes(
  bytes: Uint8Array<ArrayBuffer>,
  maxPages: number,
  signal: AbortSignal,
  wholeFileOnly: boolean,
): Promise<OpenedLocalPdf> {
  signal.throwIfAborted();
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') {
    throw new Error('Not a PDF');
  }
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  signal.throwIfAborted();
  const digest = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  const task = getDocument({
    data: bytes,
    isEvalSupported: false,
    stopAtErrors: true,
    // PDF-READ-01 whole-file-first transport: disable speculative byte-range requests.
    ...(wholeFileOnly ? { disableRange: true, disableStream: true } : {}),
  });
  let closing: Promise<void> | undefined;
  function close() {
    // Cancellation and unmount must observe the same worker destruction.
    return (closing ??= task.destroy());
  }
  function abort() {
    void close().catch(() => undefined);
  }
  signal.addEventListener('abort', abort, { once: true });
  task.onPassword = () => abort();
  try {
    const document = await task.promise;
    signal.throwIfAborted();
    if (document.numPages < 1 || document.numPages > maxPages) {
      throw new Error('Combined PDF page limit exceeded.');
    }
    const metadata = await document.getMetadata();
    if (
      (metadata.info && 'EncryptFilterName' in metadata.info && metadata.info.EncryptFilterName) ||
      (await document.getPermissions()) !== null
    ) {
      throw new Error('Encrypted PDFs are not supported.');
    }
    if (await document.getJSActions()) {
      throw new Error('PDF scripts are not supported.');
    }
    // Verify the page tree while admission is bounded by the injected page quota.
    const pages: PageGeometry[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      signal.throwIfAborted();
      const page = await document.getPage(number);
      try {
        const actions = await page.getJSActions();
        signal.throwIfAborted();
        if (actions && Object.keys(actions).length > 0) {
          throw new Error('PDF page scripts are not supported.');
        }
        const viewport = page.getViewport({ scale: 1 });
        if (
          !Number.isFinite(viewport.width) ||
          !Number.isFinite(viewport.height) ||
          viewport.width <= 0 ||
          viewport.height <= 0
        ) {
          throw new Error('Invalid PDF page dimensions.');
        }
        pages.push(pageGeometry(page.view, viewport.transform, viewport.width, viewport.height));
      } finally {
        page.cleanup();
      }
    }
    signal.throwIfAborted();
    return { document, digest, pages, close };
  } catch (error) {
    await close().catch(() => undefined);
    throw error;
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

/** Browser preview only. Server admission and hostile-PDF scanning remain independent. */
export async function openLocalPdf(
  file: File,
  maxPages: number,
  signal: AbortSignal,
): Promise<OpenedLocalPdf> {
  signal.throwIfAborted();
  const bytes = new Uint8Array(await file.arrayBuffer());
  return openPdfBytes(bytes, maxPages, signal, false);
}

/** Opens server-delivered whole-file PDF bytes with range requests disabled (PDF-READ-01). */
export function openServerPdf(
  bytes: Uint8Array<ArrayBuffer>,
  maxPages: number,
  signal: AbortSignal,
): Promise<OpenedLocalPdf> {
  return openPdfBytes(bytes, maxPages, signal, true);
}
