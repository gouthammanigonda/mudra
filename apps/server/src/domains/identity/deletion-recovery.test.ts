import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type {
  AccountDeletionIntent,
  IndependentRecoveryLedger,
} from '../../infrastructure/recovery/recovery-ledger.js';
import { createDeletionRecovery } from './deletion-recovery.js';

const intent: AccountDeletionIntent = {
  kind: 'account-deletion',
  accountId: randomUUID(),
  intentId: randomUUID(),
  preparedAt: '2026-12-16T00:00:00.000Z',
};

function setup() {
  const durable = new Map<string, AccountDeletionIntent>();
  const ledger = {
    appendOnce: vi.fn<IndependentRecoveryLedger['appendOnce']>(async (record) => {
      if (record.kind === 'account-deletion' && !durable.has(record.intentId)) {
        durable.set(record.intentId, record);
      }
    }),
    readDurableAccountIntent: vi.fn(async (key: string) => durable.get(key)),
    readVerifiedRestoreSnapshot: vi.fn<() => Promise<unknown>>(async () => [...durable.values()]),
  };
  const cleanConfirmedIntent = vi.fn<
    (record: AccountDeletionIntent) => Promise<'complete' | 'pending'>
  >(async () => 'complete');
  return {
    ...createDeletionRecovery(ledger, { cleanConfirmedIntent }),
    ledger,
    durable,
    cleanConfirmedIntent,
  };
}

describe('DEL-P03 fence recovery', () => {
  it('does not acknowledge or clean when an append has no durable readback', async () => {
    const recovery = setup();
    recovery.ledger.readDurableAccountIntent.mockRejectedValueOnce(new Error('unavailable'));
    expect(await recovery.settleFence(intent)).toBe('unconfirmed');
    expect(recovery.cleanConfirmedIntent).not.toHaveBeenCalled();
    expect(await recovery.settleFence(intent)).toBe('complete');
    expect([...recovery.durable.keys()]).toEqual([intent.intentId]);
  });

  it('reconciles a lost append acknowledgement via independent readback of the same record', async () => {
    const recovery = setup();
    recovery.ledger.appendOnce.mockImplementationOnce(async () => {
      recovery.durable.set(intent.intentId, intent);
      throw new Error('lost acknowledgement');
    });
    recovery.cleanConfirmedIntent.mockRejectedValueOnce(new Error('cleanup interrupted'));
    expect(await recovery.settleFence(intent)).toBe('pending');
    expect(await recovery.settleFence(intent)).toBe('complete');
  });

  it('rejects a durable readback whose account or timestamp differs', async () => {
    const recovery = setup();
    recovery.durable.set(intent.intentId, { ...intent, accountId: randomUUID() });
    expect(await recovery.settleFence(intent)).toBe('unconfirmed');
    expect(recovery.cleanConfirmedIntent).not.toHaveBeenCalled();
  });

  it('replays accepted intents and recovers surviving pre-ledger fences without creating new IDs', async () => {
    const recovery = setup();
    const surviving = { ...intent, accountId: randomUUID(), intentId: randomUUID() };
    recovery.durable.set(intent.intentId, intent);
    recovery.ledger.readVerifiedRestoreSnapshot.mockResolvedValueOnce([
      intent,
      {
        kind: 'document-purge',
        documentId: randomUUID(),
        generation: '1',
        preparedAt: intent.preparedAt,
      },
    ]);
    await recovery.replayAccountDeletions([intent, surviving]);
    expect(recovery.ledger.appendOnce).toHaveBeenCalledExactlyOnceWith(surviving);
    expect(recovery.cleanConfirmedIntent.mock.calls).toEqual([[intent], [surviving]]);
  });

  it('blocks restore on unavailable, malformed or contradictory evidence before cleanup', async () => {
    const recovery = setup();
    recovery.ledger.readVerifiedRestoreSnapshot.mockRejectedValueOnce(new Error('unavailable'));
    await expect(recovery.replayAccountDeletions([intent])).rejects.toThrow('unavailable');
    recovery.ledger.readVerifiedRestoreSnapshot.mockResolvedValueOnce([
      { ...intent, email: 'fixture@example.invalid' },
    ]);
    await expect(recovery.replayAccountDeletions([intent])).rejects.toThrow();
    recovery.durable.set(intent.intentId, intent);
    await expect(
      recovery.replayAccountDeletions([{ ...intent, intentId: randomUUID() }]),
    ).rejects.toThrow('Conflicting');
    expect(recovery.cleanConfirmedIntent).not.toHaveBeenCalled();
  });

  it('blocks restore while a confirmed cleanup remains pending', async () => {
    const recovery = setup();
    recovery.durable.set(intent.intentId, intent);
    recovery.cleanConfirmedIntent.mockResolvedValueOnce('pending');
    await expect(recovery.replayAccountDeletions([])).rejects.toThrow('cleanup pending');
    await expect(recovery.replayAccountDeletions([])).resolves.toBeUndefined();
  });
});
