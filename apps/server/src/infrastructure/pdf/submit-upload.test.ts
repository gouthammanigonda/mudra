import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pool } from 'mysql2';
import type { PrivateObjectStorage } from '../../domains/documents/private-object.js';
import { newObjectIdentity } from '../../domains/documents/private-object.js';
import { createUploadFingerprinter } from '../../domains/documents/upload-idempotency.js';
import { seedLimits } from '../../domains/runtime-config/limits.js';

const probeUploadRetry = vi.fn();
const replayUploadCommand = vi.fn();
const commitUploadCommand = vi.fn();
const reserveUpload = vi.fn();
const recordUploadReceipt = vi.fn();
const expireRejectedUpload = vi.fn();
const stageAndInspectUpload = vi.fn();

vi.mock('../database/upload-idempotency-command.js', () => ({
  probeUploadRetry,
  replayUploadCommand,
  commitUploadCommand,
}));
vi.mock('../database/upload-reservation-service.js', () => ({
  reserveUpload,
  recordUploadReceipt,
  expireRejectedUpload,
}));
vi.mock('./upload-staging.js', () => ({
  stageAndInspectUpload,
}));

const { submitUpload } = await import('./submit-upload.js');

const fingerprinter = createUploadFingerprinter(Buffer.alloc(32, 7));
const session = { userId: randomUUID(), sessionId: randomUUID() };
const storage: PrivateObjectStorage = {
  createOnce: vi.fn(async () => ({ kind: 'created' as const })),
  open: vi.fn(async () => Readable.from(Buffer.from('%PDF-1.7'))),
};
const deps = () => ({
  pool: {} as Pool,
  storage,
  fingerprinter,
  scratchRoot: '/tmp/synthetic-unused',
  timeoutMs: 5000,
  leaseMs: 60000,
  inspectPdf: vi.fn(),
});
const makeAdmission = () => ({
  kind: 'reserved' as const,
  reservationId: randomUUID(),
  identity: newObjectIdentity('ORIGINAL'),
  snapshot: { revision: '1', limits: seedLimits },
  reservedBytes: 16,
});
const makeInput = (signal = new AbortController().signal) => ({
  target: { kind: 'first' as const },
  operationKey: 'synthetic-op-key-1234',
  filename: 'contract.pdf',
  allowDuplicate: false,
  reservedBytes: 16,
  signal,
});

beforeEach(() => {
  vi.resetAllMocks();
  probeUploadRetry.mockResolvedValue({ kind: 'authorized', value: { kind: 'absent' } });
  expireRejectedUpload.mockResolvedValue(true);
});

describe('submitUpload resource release and replay safety', () => {
  it('releases reservation quota on pre-PUT unavailable staging failure even if release throws', async () => {
    const admission = makeAdmission();
    reserveUpload.mockResolvedValue(admission);
    stageAndInspectUpload.mockResolvedValue({ kind: 'unavailable' });
    expireRejectedUpload.mockRejectedValue(new Error('transient db failure'));

    const result = await submitUpload(
      deps(),
      session,
      Readable.from(Buffer.from('%PDF-')),
      makeInput(),
    );
    expect(result).toEqual({ kind: 'unavailable', reservationId: admission.reservationId });
    expect(expireRejectedUpload).toHaveBeenCalledOnce();
    expect(commitUploadCommand).not.toHaveBeenCalled();
  });

  it('preserves primary ingress-rejected verdict when quota release throws', async () => {
    const admission = makeAdmission();
    reserveUpload.mockResolvedValue(admission);
    stageAndInspectUpload.mockResolvedValue({
      kind: 'ingress-rejected',
      code: 'INVALID_SIGNATURE',
    });
    expireRejectedUpload.mockRejectedValue(new Error('transient db failure'));

    const result = await submitUpload(
      deps(),
      session,
      Readable.from(Buffer.from('bad')),
      makeInput(),
    );
    expect(result).toEqual({
      kind: 'ingress-rejected',
      code: 'INVALID_SIGNATURE',
      reservationId: admission.reservationId,
    });
    expect(expireRejectedUpload).toHaveBeenCalledOnce();
  });

  it.each(['exists', 'uncertain', 'readback', 'cleanup'] as const)(
    'retains reservation when staging requires reconciliation (%s)',
    async (reason) => {
      const admission = makeAdmission();
      reserveUpload.mockResolvedValue(admission);
      stageAndInspectUpload.mockResolvedValue({ kind: 'reconciliation-required', reason });

      const result = await submitUpload(
        deps(),
        session,
        Readable.from(Buffer.from('%PDF-')),
        makeInput(),
      );
      expect(result).toEqual({
        kind: 'reconciliation-required',
        reason,
        reservationId: admission.reservationId,
      });
      expect(expireRejectedUpload).not.toHaveBeenCalled();
      expect(commitUploadCommand).not.toHaveBeenCalled();
    },
  );

  it('retains reservation on uncertain commitUploadCommand exception', async () => {
    const admission = makeAdmission();
    reserveUpload.mockResolvedValue(admission);
    stageAndInspectUpload.mockResolvedValue({
      kind: 'inspected',
      receipt: { byteLength: 8, sha256: 'a'.repeat(64) },
      inspection: { kind: 'inspection-verified', pageCount: 1, pages: [{}] },
    });
    commitUploadCommand.mockRejectedValue(new Error('Lost commit ack'));

    const result = await submitUpload(
      deps(),
      session,
      Readable.from(Buffer.from('%PDF-1.7')),
      makeInput(),
    );
    expect(result).toEqual({ kind: 'unavailable', reservationId: admission.reservationId });
    expect(expireRejectedUpload).not.toHaveBeenCalled();
  });

  it('releases reservation on non-written commit outcomes without duplicate external writes', async () => {
    const admission = makeAdmission();
    reserveUpload.mockResolvedValue(admission);
    stageAndInspectUpload.mockResolvedValue({
      kind: 'inspected',
      receipt: { byteLength: 8, sha256: 'a'.repeat(64) },
      inspection: { kind: 'inspection-verified', pageCount: 1, pages: [{}] },
    });
    commitUploadCommand.mockResolvedValue({
      kind: 'authorized',
      value: { kind: 'revision-conflict', currentRevision: '2' },
    });

    const result = await submitUpload(
      deps(),
      session,
      Readable.from(Buffer.from('%PDF-1.7')),
      makeInput(),
    );
    expect(result.kind).toBe('command');
    expect(expireRejectedUpload).toHaveBeenCalledOnce();
    expect(storage.createOnce).not.toHaveBeenCalled();
  });

  it('releases reservation if aborted or page count mismatches after inspection', async () => {
    const admission = makeAdmission();
    reserveUpload.mockResolvedValue(admission);
    stageAndInspectUpload.mockResolvedValue({
      kind: 'inspected',
      receipt: { byteLength: 8, sha256: 'a'.repeat(64) },
      inspection: { kind: 'inspection-verified', pageCount: 2, pages: [{}] },
    });

    const result = await submitUpload(
      deps(),
      session,
      Readable.from(Buffer.from('%PDF-1.7')),
      makeInput(),
    );
    expect(result).toEqual({ kind: 'unavailable', reservationId: admission.reservationId });
    expect(expireRejectedUpload).toHaveBeenCalledOnce();
    expect(commitUploadCommand).not.toHaveBeenCalled();
  });

  it('replays concurrent commit after non-reserved admission without extra staging, and skips probe when aborted', async () => {
    reserveUpload.mockResolvedValueOnce({ kind: 'revision-conflict', currentRevision: '2' });
    probeUploadRetry
      .mockResolvedValueOnce({ kind: 'authorized', value: { kind: 'absent' } })
      .mockResolvedValueOnce({ kind: 'authorized', value: { kind: 'present' } });
    replayUploadCommand.mockResolvedValue({
      kind: 'authorized',
      value: { kind: 'replay-reference' },
    });

    const replayed = await submitUpload(
      deps(),
      session,
      Readable.from(Buffer.from('%PDF-1.7')),
      makeInput(),
    );
    expect(replayed).toEqual({
      kind: 'command',
      outcome: { kind: 'authorized', value: { kind: 'replay-reference' } },
    });
    expect(stageAndInspectUpload).not.toHaveBeenCalled();

    probeUploadRetry.mockResolvedValueOnce({ kind: 'authorized', value: { kind: 'absent' } });
    const controller = new AbortController();
    reserveUpload.mockImplementationOnce(async () => {
      controller.abort();
      return { kind: 'unavailable' as const };
    });
    const aborted = await submitUpload(
      deps(),
      session,
      Readable.from(Buffer.from('%PDF-1.7')),
      makeInput(controller.signal),
    );
    expect(aborted).toEqual({ kind: 'unavailable' });
    expect(probeUploadRetry).toHaveBeenCalledTimes(3);
  });
});
