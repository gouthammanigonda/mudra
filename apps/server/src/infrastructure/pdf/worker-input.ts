import { createWriteStream } from 'node:fs';
import { chmod, mkdtemp, rm } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type { Readable } from 'node:stream';
import { stagePdfBytes, type StagedPdfBytes } from '../../domains/documents/pdf-ingress.js';

type InputFailure = 'INPUT_UNAVAILABLE' | 'INTEGRITY_MISMATCH' | 'CLEANUP_FAILED';

export class PdfWorkerInputError extends Error {
  constructor(readonly code: InputFailure) {
    super(code);
    this.name = 'PdfWorkerInputError';
  }
}

type InputOptions = Readonly<{
  scratchRoot: string;
  maxBytes: number;
  timeoutMs: number;
  signal: AbortSignal;
}>;

// A trusted caller supplies an authorized, immutable object stream and its recorded receipt.
// The scratch root must be private and bounded; the worker mount and admission are separate.
export async function withVerifiedPdfInput<T>(
  source: Readable,
  expected: StagedPdfBytes,
  options: InputOptions,
  inspect: (directory: string, signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const { scratchRoot, maxBytes, timeoutMs, signal } = options;
  if (
    !isAbsolute(scratchRoot) ||
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    !Number.isSafeInteger(expected.byteLength) ||
    expected.byteLength < 5 ||
    expected.byteLength > maxBytes ||
    !/^[a-f0-9]{64}$/.test(expected.sha256) ||
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2_147_483_647
  ) {
    source.destroy();
    throw new PdfWorkerInputError('INPUT_UNAVAILABLE');
  }
  if (signal.aborted) {
    source.destroy();
    throw new PdfWorkerInputError('INPUT_UNAVAILABLE');
  }

  let directory: string | undefined;
  let outcome: { ok: true; value: T } | { ok: false; error: PdfWorkerInputError };
  try {
    directory = await mkdtemp(join(scratchRoot, 'mudra-pdf-'));
    await chmod(directory, 0o700);
    const input = join(directory, 'input.pdf');
    const receipt = await stagePdfBytes(
      source,
      createWriteStream(input, { flags: 'wx', mode: 0o600 }),
      { maxBytes: expected.byteLength, timeoutMs, signal },
    );
    if (receipt.byteLength !== expected.byteLength || receipt.sha256 !== expected.sha256) {
      throw new PdfWorkerInputError('INTEGRITY_MISMATCH');
    }
    await chmod(input, 0o400);
    if (signal.aborted) throw new PdfWorkerInputError('INPUT_UNAVAILABLE');

    // Callback must await all isolated worker activity before returning.
    const value = await inspect(directory, signal);
    if (signal.aborted) throw new PdfWorkerInputError('INPUT_UNAVAILABLE');
    outcome = { ok: true, value };
  } catch (error) {
    outcome = {
      ok: false,
      error:
        error instanceof PdfWorkerInputError
          ? error
          : new PdfWorkerInputError('INPUT_UNAVAILABLE'),
    };
  }
  source.destroy();
  if (directory) {
    try {
      await rm(directory, { recursive: true, force: true });
    } catch {
      throw new PdfWorkerInputError('CLEANUP_FAILED');
    }
  }
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}
