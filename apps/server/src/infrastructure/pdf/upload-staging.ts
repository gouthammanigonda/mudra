import { createReadStream, createWriteStream } from 'node:fs';
import { chmod, mkdtemp, rm } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type { Readable } from 'node:stream';
import { PdfIngressError, stagePdfBytes } from '../../domains/documents/pdf-ingress.js';
import {
  verifyObjectIdentity,
  type ObjectIdentity,
  type PrivateObjectReceipt,
  type PrivateObjectStorage,
} from '../../domains/documents/private-object.js';
import { PdfWorkerInputError, withVerifiedPdfInput } from './worker-input.js';

type UploadStagingOptions = Readonly<{
  identity: ObjectIdentity;
  scratchRoot: string;
  maxBytes: number;
  timeoutMs: number;
  signal: AbortSignal;
}>;

type StagingResult<T> =
  | Readonly<{ kind: 'inspected'; receipt: PrivateObjectReceipt; inspection: T }>
  | Readonly<{ kind: 'ingress-rejected'; code: PdfIngressError['code'] }>
  | Readonly<{ kind: 'unavailable' }>
  | Readonly<{
      kind: 'reconciliation-required';
      reason: 'exists' | 'uncertain' | 'readback' | 'cleanup';
    }>;

// Caller owns a durable reservation/object, bounded private root and shared admission.
// recordReceipt must commit under account authority before PUT; inspect must await
// sandbox termination. An inspected result is not document acceptance.
export async function stageAndInspectUpload<T>(
  source: Readable,
  storage: PrivateObjectStorage,
  options: UploadStagingOptions,
  recordReceipt: (receipt: PrivateObjectReceipt, signal: AbortSignal) => Promise<void>,
  inspect: (directory: string, signal: AbortSignal) => Promise<T>,
): Promise<StagingResult<T>> {
  const { scratchRoot, maxBytes, timeoutMs, signal } = options;
  let identity: ObjectIdentity;
  try {
    identity = verifyObjectIdentity(options.identity);
    if (
      identity.kind !== 'ORIGINAL' ||
      !isAbsolute(scratchRoot) ||
      !Number.isSafeInteger(maxBytes) ||
      maxBytes < 1 ||
      !Number.isInteger(timeoutMs) ||
      timeoutMs < 1 ||
      timeoutMs > 2_147_483_647 ||
      signal.aborted
    ) {
      throw new Error('Invalid staging settings');
    }
  } catch {
    source.destroy();
    return { kind: 'unavailable' };
  }

  const abort = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  let directory: string | undefined;
  let receipt: PrivateObjectReceipt | undefined;
  let writeStarted = false;
  let outcome: StagingResult<T> | undefined;
  // Observe early stream errors during asynchronous scratch creation.
  const observeError = () => {};
  source.on('error', observeError);
  try {
    directory = await mkdtemp(join(scratchRoot, 'mudra-upload-'));
    await chmod(directory, 0o700);
    const input = join(directory, 'input.pdf');
    receipt = await stagePdfBytes(
      source,
      createWriteStream(input, { flags: 'wx', mode: 0o600 }),
      { maxBytes, timeoutMs, signal: abort },
    );
    await chmod(input, 0o400);
    if (abort.aborted) throw new Error('Cancelled staging');
    await recordReceipt(receipt, abort);
    if (abort.aborted) throw new Error('Cancelled staging');

    writeStarted = true;
    const upload = createReadStream(input);
    upload.on('error', observeError);
    try {
      const result = await storage.createOnce(identity, upload, receipt, abort);
      if (result.kind !== 'created') {
        outcome = { kind: 'reconciliation-required', reason: result.kind };
      }
    } finally {
      upload.destroy();
    }
  } catch (error) {
    if (writeStarted) {
      outcome = { kind: 'reconciliation-required', reason: 'uncertain' };
    } else if (error instanceof PdfIngressError) {
      outcome = { kind: 'ingress-rejected', code: error.code };
    } else {
      outcome = { kind: 'unavailable' };
    }
  }
  source.destroy();
  if (directory) {
    try {
      await rm(directory, { recursive: true, force: true });
    } catch {
      return { kind: 'reconciliation-required', reason: 'cleanup' };
    }
  }
  if (outcome) return outcome;
  if (!receipt || !writeStarted || abort.aborted) {
    return { kind: 'reconciliation-required', reason: 'uncertain' };
  }

  try {
    // Independently download; never inspect only the pre-write copy or trust ETag.
    const stored = await storage.open(identity, abort);
    const inspection = await withVerifiedPdfInput(
      stored,
      receipt,
      { scratchRoot, maxBytes, timeoutMs, signal: abort },
      inspect,
    );
    if (abort.aborted) return { kind: 'reconciliation-required', reason: 'uncertain' };
    return { kind: 'inspected', receipt, inspection };
  } catch (error) {
    return {
      kind: 'reconciliation-required',
      reason:
        error instanceof PdfWorkerInputError && error.code === 'CLEANUP_FAILED'
          ? 'cleanup'
          : 'readback',
    };
  }
}
