import { Writable, type Readable } from 'node:stream';
import type { Pool } from 'mysql2';
import { PdfIngressError, stagePdfBytes } from '../../domains/documents/pdf-ingress.js';
import type { PrivateObjectStorage } from '../../domains/documents/private-object.js';
import type { PdfValidationResult } from '../../domains/documents/pdf-validation.js';
import type { createUploadFingerprinter } from '../../domains/documents/upload-idempotency.js';
import type { SessionIdentity } from '../../domains/identity/session-activity.js';
import { seedLimits } from '../../domains/runtime-config/limits.js';
import {
  commitUploadCommand,
  probeUploadRetry,
  replayUploadCommand,
} from '../database/upload-idempotency-command.js';
import {
  expireRejectedUpload,
  recordUploadReceipt,
  reserveUpload,
  type Target,
} from '../database/upload-reservation-service.js';
import { stageAndInspectUpload } from './upload-staging.js';

type UploadDependencies = Readonly<{
  pool: Pool;
  storage: PrivateObjectStorage;
  fingerprinter: ReturnType<typeof createUploadFingerprinter>;
  scratchRoot: string;
  timeoutMs: number;
  leaseMs: number;
  // Trusted isolated-worker adapter; validates the bounded worker response.
  inspectPdf: (
    directory: string,
    maxPages: number,
    signal: AbortSignal,
  ) => Promise<PdfValidationResult>;
}>;

type UploadInput = Readonly<{
  target: Target;
  operationKey: string;
  filename: string;
  allowDuplicate: boolean;
  reservedBytes: number;
  signal: AbortSignal;
}>;

// Internal application composition. The HTTP adapter must already establish
// exact Origin/CSRF/session, bounded multipart metadata and shared admission
// before calling this service. No caller-supplied parser verdict or hash.
export async function submitUpload(
  dependencies: UploadDependencies,
  session: SessionIdentity,
  source: Readable,
  input: UploadInput,
) {
  const { pool, storage, fingerprinter, scratchRoot, timeoutMs, leaseMs, inspectPdf } =
    dependencies;
  const identity = {
    accountId: session.userId,
    target: input.target,
    key: input.operationKey,
    filename: input.filename,
    allowDuplicate: input.allowDuplicate,
  };
  const observeError = () => {};
  source.on('error', observeError);
  let reservationId: string | undefined;
  try {
    if (input.signal.aborted) return { kind: 'unavailable' as const };
    const signal = AbortSignal.any([input.signal, AbortSignal.timeout(timeoutMs)]);
    const probe = () => probeUploadRetry(pool, fingerprinter, session, identity);
    // Existing operations are re-hashed from actual incoming bytes; no new
    // reservation, parser or private PUT is necessary on this replay path.
    const replay = async () => {
      const receipt = await stagePdfBytes(
        source,
        new Writable({
          write(_chunk, _encoding, callback) {
            callback();
          },
        }),
        { maxBytes: seedLimits.maxPdfBytesPerRequest, timeoutMs, signal },
      );
      return replayUploadCommand(pool, fingerprinter, session, identity, receipt, signal);
    };

    const existing = await probe();
    if (existing.kind !== 'authorized' || existing.value.kind === 'denied') {
      return { kind: 'denied' as const };
    }
    if (existing.value.kind === 'present') {
      return { kind: 'command' as const, outcome: await replay() };
    }
    const admission = await reserveUpload(
      pool,
      session,
      input.target,
      input.reservedBytes,
      leaseMs,
    );
    if (admission.kind !== 'reserved') {
      // A concurrent same-key acceptance might have advanced revision or
      // consumed the last slot between probe and reservation. Recheck before
      // returning an admission failure; the source has not been consumed.
      if (admission.kind !== 'denied') {
        if (signal.aborted) return { kind: 'unavailable' as const };
        const current = await probe();
        if (current.kind === 'authorized' && current.value.kind === 'present') {
          return { kind: 'command' as const, outcome: await replay() };
        }
      }
      return admission;
    }
    reservationId = admission.reservationId;
    const releaseRejected = () => expireRejectedUpload(pool, session, input.target, admission);
    const staged = await stageAndInspectUpload(
      source,
      storage,
      {
        identity: admission.identity,
        scratchRoot,
        maxBytes: admission.reservedBytes,
        timeoutMs,
        signal,
      },
      (receipt, stageSignal) =>
        recordUploadReceipt(pool, session, input.target, admission, receipt, stageSignal),
      (directory, workerSignal) =>
        inspectPdf(directory, admission.snapshot.limits.maxPdfPagesPerRequest, workerSignal),
    );
    if (staged.kind !== 'inspected') {
      // stageAndInspectUpload returns 'unavailable' only before storage.createOnce starts
      // and after scratch cleanup succeeds; retain reservation on any reconciliation-required.
      if (staged.kind === 'ingress-rejected' || staged.kind === 'unavailable') {
        try {
          await releaseRejected();
        } catch {
          // Preserve the primary failure; the durable reservation still expires via leaseMs.
        }
      }
      return { ...staged, reservationId };
    }
    if (staged.inspection.kind !== 'inspection-verified') {
      try {
        await releaseRejected();
      } catch {
        // Preserve the PDF rejection verdict if quota release cannot complete.
      }
      return { ...staged.inspection, reservationId };
    }
    if (staged.inspection.pageCount !== staged.inspection.pages.length || signal.aborted) {
      try {
        await releaseRejected();
      } catch {
        // Preserve unavailable outcome if release fails after cancellation.
      }
      return { kind: 'unavailable' as const, reservationId };
    }
    const outcome = await commitUploadCommand(
      pool,
      fingerprinter,
      session,
      input.target,
      input.operationKey,
      admission,
      {
        receipt: staged.receipt,
        pages: staged.inspection.pages,
        filename: input.filename,
        allowDuplicate: input.allowDuplicate,
      },
      signal,
    );
    // Non-written attempts retain their durable reconciliation reference.
    // Never blindly delete a provider object after an uncertain DB commit.
    if (outcome.kind === 'authorized' && outcome.value.kind === 'written') {
      return { kind: 'command' as const, outcome };
    }
    await releaseRejected();
    return { kind: 'command' as const, outcome, reservationId };
  } catch (error) {
    if (error instanceof PdfIngressError) {
      return { kind: 'ingress-rejected' as const, code: error.code, reservationId };
    }
    return { kind: 'unavailable' as const, reservationId };
  } finally {
    source.destroy();
  }
}
