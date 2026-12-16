// The executor owns the immutable private source and bounded, isolated process lifecycle.
export type QpdfOperation = 'encryption' | 'structure';

export type QpdfProcessResult =
  | Readonly<{ kind: 'exit'; code: number; diagnostic: boolean }>
  | Readonly<{ kind: 'unavailable' }>;

export type QpdfExecutor = (
  operation: QpdfOperation,
  signal: AbortSignal,
) => Promise<QpdfProcessResult>;

export type PdfStructureResult =
  | Readonly<{ kind: 'structure-verified' }>
  | Readonly<{ kind: 'encrypted' }>
  | Readonly<{ kind: 'structure-rejected'; reason: 'warning' | 'error' }>
  | Readonly<{ kind: 'unavailable' }>;

export function qpdfInspectionArgs(operation: QpdfOperation): readonly string[] {
  return operation === 'encryption' ? ['--is-encrypted'] : ['--suppress-recovery', '--check'];
}

// This is a structural gate only; content, geometry and acceptance remain separate.
export async function inspectPdfStructure(
  execute: QpdfExecutor,
  signal: AbortSignal,
): Promise<PdfStructureResult> {
  try {
    if (signal.aborted) return { kind: 'unavailable' };
    const encryption = await execute('encryption', signal);
    if (signal.aborted || encryption.kind !== 'exit' || encryption.diagnostic) {
      return { kind: 'unavailable' };
    }
    if (encryption.code === 0) return { kind: 'encrypted' };
    if (encryption.code !== 2) return { kind: 'unavailable' };

    const structure = await execute('structure', signal);
    if (signal.aborted || structure.kind !== 'exit') return { kind: 'unavailable' };
    if (structure.code === 3) return { kind: 'structure-rejected', reason: 'warning' };
    // Exit 2 can include I/O failures; do not assume the document is corrupted.
    if (structure.code === 2) return { kind: 'structure-rejected', reason: 'error' };
    if (structure.code !== 0 || structure.diagnostic) return { kind: 'unavailable' };
    return { kind: 'structure-verified' };
  } catch {
    return { kind: 'unavailable' };
  }
}
