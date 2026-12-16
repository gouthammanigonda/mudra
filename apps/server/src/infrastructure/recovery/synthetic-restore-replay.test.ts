import { createHash } from 'node:crypto';
import { describe, expect, test, vi } from 'vitest';
import { createDeletionRecovery } from '../../domains/identity/deletion-recovery.js';
import type { AccountDeletionIntent, RecoveryRecord } from './recovery-ledger.js';
import { rehearseSyntheticRestore } from './synthetic-restore-replay.js';

const capturedAt = '2026-12-16T00:00:00.000Z';
const cutover = '2026-12-17T00:00:00.000Z';
const boundary = 'fixture-writers-fenced';
const intent: AccountDeletionIntent = {
  kind: 'account-deletion',
  accountId: 'fixture-account',
  intentId: '11111111-1111-4111-8111-111111111111',
  preparedAt: '2026-12-16T12:00:00.000Z',
};
const purge = {
  kind: 'document-purge',
  documentId: '22222222-2222-4222-8222-222222222222',
  generation: '1',
  preparedAt: intent.preparedAt,
} as const;

function fixture() {
  const backup = { id: 'fixture-backup', capturedAt };
  const objects = [
    {
      key: `v1/account-deletion/${intent.intentId}.json`,
      bytes: Buffer.from(JSON.stringify(intent)),
    },
    {
      key: `v1/document-purge/${purge.documentId}/1.json`,
      bytes: Buffer.from(JSON.stringify(purge)),
    },
  ];
  const input = {
    backup,
    cutover,
    coverage: {
      backup: { ...backup },
      cutover,
      boundary,
      intervals: [{ from: capturedAt, through: cutover }],
      expected: objects.map(({ key, bytes }) => ({
        key,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      })),
    },
    pages: [{ boundary, cursor: null, nextCursor: null, objects }],
    survivingFences: [] as AccountDeletionIntent[],
  };
  const durable = new Map<string, AccountDeletionIntent>([[intent.intentId, intent]]);
  const clean = vi.fn<(record: AccountDeletionIntent) => Promise<'complete' | 'pending'>>(
    async () => 'complete',
  );
  const ports = {
    readWriterBoundary: vi.fn(async () => boundary),
    replayAccounts: vi.fn(
      async (records: readonly RecoveryRecord[], fences: readonly AccountDeletionIntent[]) => {
        const recovery = createDeletionRecovery(
          {
            async appendOnce(record) {
              if (record.kind === 'account-deletion' && !durable.has(record.intentId)) {
                durable.set(record.intentId, record);
              }
            },
            async readDurableAccountIntent(id) {
              return durable.get(id);
            },
            async readVerifiedRestoreSnapshot() {
              return records;
            },
          },
          { cleanConfirmedIntent: clean },
        );
        await recovery.replayAccountDeletions(fences);
      },
    ),
    replayDocumentPurge: vi.fn<
      (
        record: Extract<RecoveryRecord, { kind: 'document-purge' }>,
      ) => Promise<'complete' | 'pending'>
    >(async () => 'complete'),
    verifyReadiness: vi.fn(async (): Promise<'verified' | 'pending'> => 'verified'),
  };
  return { input, ports, clean, durable };
}

describe('REC-C03 isolated combined replay', () => {
  test('requires both recovery kinds and final readiness', async () => {
    const f = fixture();
    const result = await rehearseSyntheticRestore(f.input, f.ports);
    expect(result).toBe('synthetic-replay-complete');
    expect(f.clean).toHaveBeenCalledExactlyOnceWith(intent);
    expect(f.ports.replayDocumentPurge).toHaveBeenCalledExactlyOnceWith(purge);
    expect(f.ports.verifyReadiness).toHaveBeenCalledTimes(1);
  });

  test('rejects incomplete inventory before any replay', async () => {
    const f = fixture();
    f.input.pages[0]!.objects.pop();
    await expect(rehearseSyntheticRestore(f.input, f.ports)).rejects.toThrow('blocked');
    expect(f.ports.replayAccounts).not.toHaveBeenCalled();
    expect(f.ports.replayDocumentPurge).not.toHaveBeenCalled();
  });

  test('reconciles a surviving fence via the actual identity replay primitive', async () => {
    const f = fixture();
    const surviving = {
      ...intent,
      accountId: 'another-fixture-account',
      intentId: '33333333-3333-4333-8333-333333333333',
    };
    f.input.survivingFences.push(surviving);
    const result = await rehearseSyntheticRestore(f.input, f.ports);
    expect(result).toBe('synthetic-replay-complete');
    expect(f.durable.get(surviving.intentId)).toEqual(surviving);
    expect(f.clean.mock.calls).toEqual([[intent], [surviving]]);
  });

  test('blocks contradictory fences before either cleanup kind', async () => {
    const f = fixture();
    f.input.survivingFences.push({ ...intent, accountId: 'wrong-account' });
    await expect(rehearseSyntheticRestore(f.input, f.ports)).rejects.toThrow('blocked');
    expect(f.clean).not.toHaveBeenCalled();
    expect(f.ports.replayDocumentPurge).not.toHaveBeenCalled();
  });

  test('blocks pending account cleanup and pending document purge', async () => {
    const f = fixture();
    f.clean.mockResolvedValueOnce('pending');
    await expect(rehearseSyntheticRestore(f.input, f.ports)).rejects.toThrow('blocked');
    expect(f.ports.replayDocumentPurge).not.toHaveBeenCalled();
    f.ports.replayDocumentPurge.mockResolvedValueOnce('pending');
    await expect(rehearseSyntheticRestore(f.input, f.ports)).rejects.toThrow('blocked');
    expect(f.ports.verifyReadiness).not.toHaveBeenCalled();
  });

  test('blocks a changed writer boundary and incomplete readiness', async () => {
    const f = fixture();
    f.ports.readWriterBoundary.mockResolvedValueOnce('changed');
    await expect(rehearseSyntheticRestore(f.input, f.ports)).rejects.toThrow('blocked');
    expect(f.clean).not.toHaveBeenCalled();
    f.ports.verifyReadiness.mockResolvedValueOnce('pending');
    await expect(rehearseSyntheticRestore(f.input, f.ports)).rejects.toThrow('blocked');
  });

  test('restarts from verified inventory after simulated interruption', async () => {
    const f = fixture();
    f.ports.replayDocumentPurge.mockRejectedValueOnce(new Error('synthetic interruption'));
    await expect(rehearseSyntheticRestore(f.input, f.ports)).rejects.toThrow('blocked');
    expect(f.ports.verifyReadiness).not.toHaveBeenCalled();
    const result = await rehearseSyntheticRestore(f.input, f.ports);
    expect(result).toBe('synthetic-replay-complete');
    expect(f.clean).toHaveBeenCalledTimes(2);
    expect(f.ports.replayDocumentPurge).toHaveBeenCalledTimes(2);
  });
});
