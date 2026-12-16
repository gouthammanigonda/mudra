import {
  verifyPageGeometry,
  type NativePageObservation,
  type RenderedPageObservation,
} from './page-geometry.js';
import { inspectPdfStructure, type QpdfExecutor } from './qpdf-structure.js';

type ContentVerdict = 'clear' | 'unsafe' | 'unavailable';

type GeometryObservations =
  | Readonly<{
      kind: 'observed';
      native: readonly NativePageObservation[];
      rendered: readonly RenderedPageObservation[];
    }>
  | Readonly<{ kind: 'unavailable' }>;

export type PdfValidationPorts = Readonly<{
  executeStructure: QpdfExecutor;
  inspectContent: (signal: AbortSignal) => Promise<ContentVerdict>;
  observeGeometry: (maxPages: number, signal: AbortSignal) => Promise<GeometryObservations>;
}>;

export type PdfValidationResult =
  | Readonly<{
      kind: 'inspection-verified';
      pageCount: number;
      pages: readonly NativePageObservation[];
    }>
  | Readonly<{
      kind: 'rejected';
      reason:
        | 'ENCRYPTED'
        | 'STRUCTURE_WARNING'
        | 'UNSAFE_CONTENT'
        | 'PAGE_COUNT'
        | 'INVALID_GEOMETRY'
        | 'PARSER_DISAGREEMENT';
    }>
  | Readonly<{ kind: 'unavailable' }>;

// All ports must inspect the same verified immutable source in a bounded worker.
// Only a completed content-policy inspection may return clear. This is not upload
// acceptance, a sandbox, an authorization decision or a public error mapping.
export async function validatePdfInspection(
  ports: PdfValidationPorts,
  maxPages: number,
  signal: AbortSignal,
): Promise<PdfValidationResult> {
  if (!Number.isSafeInteger(maxPages) || maxPages < 1 || signal.aborted) {
    return { kind: 'unavailable' };
  }

  try {
    const structure = await inspectPdfStructure(ports.executeStructure, signal);
    if (signal.aborted) return { kind: 'unavailable' };
    if (structure.kind === 'encrypted') return { kind: 'rejected', reason: 'ENCRYPTED' };
    if (structure.kind === 'structure-rejected' && structure.reason === 'warning') {
      return { kind: 'rejected', reason: 'STRUCTURE_WARNING' };
    }
    // Exit 2 cannot reliably distinguish damage from system/I/O failure.
    if (structure.kind !== 'structure-verified') return { kind: 'unavailable' };

    const content = await ports.inspectContent(signal);
    if (signal.aborted) return { kind: 'unavailable' };
    if (content === 'unsafe') return { kind: 'rejected', reason: 'UNSAFE_CONTENT' };
    if (content !== 'clear') return { kind: 'unavailable' };

    const geometry = await ports.observeGeometry(maxPages, signal);
    if (signal.aborted || geometry.kind !== 'observed') return { kind: 'unavailable' };
    const result = verifyPageGeometry(geometry.native, geometry.rendered, maxPages);
    if (result.kind === 'rejected') return result;
    const pages = geometry.native.map((page) =>
      Object.freeze({
        media: Object.freeze([...page.media] as [number, number, number, number]),
        crop: Object.freeze([...page.crop] as [number, number, number, number]),
        rotation: page.rotation,
        userUnit: page.userUnit,
      }),
    );
    return {
      kind: 'inspection-verified',
      pageCount: result.pageCount,
      pages: Object.freeze(pages),
    };
  } catch {
    // Do not disclose parser exceptions or diagnostics.
    return { kind: 'unavailable' };
  }
}
