import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { PageGeometry } from './pageGeometry';
import { Button } from '../ui';
import './local-pdf-canvas.scss';

type Props = {
  document: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  geometry?: PageGeometry;
  overlay?: ReactNode;
  preparationPageId?: string;
  allowRetry?: boolean;
  onDisplayed?: () => void;
};

/** Render only mounted, near-visible pages; no links, forms, scripting or annotation UI. */
export function LocalPdfCanvas({
  document,
  pageNumber,
  zoom,
  geometry,
  overlay,
  preparationPageId,
  allowRetry = false,
  onDisplayed,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderTail = useRef<Promise<void>>(Promise.resolve());
  const [near, setNear] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setNear(Boolean(entry?.isIntersecting)),
      { rootMargin: '300px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const element = canvas.current;
    if (!element || !near) return;
    let cancelled = false;
    let cancelRender: (() => void) | undefined;
    async function render() {
      if (!element || cancelled) return;
      setStatus('loading');
      let page: PDFPageProxy | undefined;
      try {
        page = await document.getPage(pageNumber);
        if (cancelled) return;
        const natural = page.getViewport({ scale: 1 });
        const cssScale = (Math.min(1, 640 / natural.width) * zoom) / 100;
        const pixelScale = Math.min(
          cssScale * Math.min(window.devicePixelRatio || 1, 2),
          2048 / natural.width,
          2048 / natural.height,
          Math.sqrt(4_000_000 / (natural.width * natural.height)),
        );
        const viewport = page.getViewport({ scale: pixelScale });
        const context = element.getContext('2d');
        if (!context) throw new Error('Canvas unavailable');
        element.width = Math.max(1, Math.floor(viewport.width));
        element.height = Math.max(1, Math.floor(viewport.height));
        element.style.width = geometry ? '100%' : natural.width * cssScale + 'px';
        element.style.height = geometry ? '100%' : 'auto';
        const task = page.render({ canvas: element, canvasContext: context, viewport });
        cancelRender = () => task.cancel();
        await task.promise;
        if (!cancelled) setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      } finally {
        page?.cleanup();
      }
    }
    // A cancelled render must settle before another attempt can reuse its canvas.
    const completion = renderTail.current.then(render).catch(() => {
      if (!cancelled) setStatus('error');
    });
    renderTail.current = completion;
    return () => {
      cancelled = true;
      cancelRender?.();
      void completion.then(() => {
        // Offscreen/unmounted canvases no longer need their pixel backing store.
        if (!element.isConnected) {
          element.width = 0;
          element.height = 0;
        }
      });
    };
  }, [document, pageNumber, zoom, near, geometry, attempt]);

  // A near-visible pre-render is not yet a successfully displayed page.
  useEffect(() => {
    if (!near || status !== 'ready' || !onDisplayed || !canvas.current) return;
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (
        active &&
        entry?.isIntersecting &&
        entry.intersectionRect.width > 0 &&
        entry.intersectionRect.height > 0
      ) {
        active = false;
        observer.disconnect();
        onDisplayed();
      }
    });
    observer.observe(canvas.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [near, status, onDisplayed]);
  return (
    <div
      ref={container}
      data-preparation-page={preparationPageId}
      className={
        geometry
          ? 'mudra-local-pdf-canvas mudra-local-pdf-canvas--geometry'
          : 'mudra-local-pdf-canvas'
      }
      aria-label={'PDF page ' + pageNumber}
      style={
        geometry
          ? {
              width: (Math.min(640, geometry.width) * zoom) / 100,
              aspectRatio: geometry.width / geometry.height,
            }
          : undefined
      }
    >
      {near && <canvas ref={canvas} aria-label={'Rendered PDF page ' + pageNumber} role="img" />}
      {near && status === 'loading' && (
        <p className="mudra-render-status" role="status">
          Rendering page…
        </p>
      )}
      {near && status === 'error' && (
        <div className="mudra-render-status">
          <p role="alert">Page could not be rendered.</p>
          {allowRetry && (
            <Button
              label="Retry page rendering"
              variant="secondary"
              onClick={() => setAttempt((value) => value + 1)}
            />
          )}
        </div>
      )}
      {overlay}
    </div>
  );
}
