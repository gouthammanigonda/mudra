import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { newObjectIdentity } from '../../domains/documents/private-object.js';
import { createSettlementWorker, type SettlementStore } from './object-settlement.js';

function fixture() {
  const object = newObjectIdentity('ORIGINAL');
  const intent = {
    kind: 'account-deletion' as const,
    accountId: randomUUID(),
    intentId: randomUUID(),
    preparedAt: new Date().toISOString(),
  };
  const request = { intent, attemptId: randomUUID(), objectId: object.id };
  const claim = { jobId: randomUUID(), owner: 'worker-1', fence: '9007199254740992' };
  const snapshot = {
    claim: { ...claim },
    leaseActive: true,
    binding: structuredClone(request),
    key: object.key,
    kind: object.kind,
    state: 'VERIFIED',
    due: true,
    files: 0,
    reservations: 0,
    attempts: 0,
    marks: 0,
    finals: 0,
    inventoryComplete: true,
    writesClosed: true,
  };
  const readDurableAccountIntent = vi.fn(async (): Promise<unknown> => intent);
  const markDeleting = vi.fn(async () => {
    snapshot.state = 'DELETING';
    return true;
  });
  const recordAbsence = vi.fn(async () => true);
  let inTransaction = false;
  const store: SettlementStore = {
    async locked(_attempt, _claim, work) {
      inTransaction = true;
      try {
        return await work(snapshot, { markDeleting, recordAbsence });
      } finally {
        inTransaction = false;
      }
    },
  };
  const writes = vi.fn(async (): Promise<'settled' | 'unknown'> => 'settled');
  const remove = vi.fn(async (): Promise<'acknowledged' | 'unknown'> => {
    if (inTransaction || snapshot.state !== 'DELETING') throw Error('unsafe removal');
    return 'acknowledged';
  });
  const verify = vi.fn(
    async (): Promise<'absent-all-versions' | 'present' | 'unknown'> => 'absent-all-versions',
  );
  const controller = new AbortController();
  const run = (payload: unknown = request) =>
    createSettlementWorker({ readDurableAccountIntent }, store, { writes, remove, verify })(
      payload,
      claim,
      controller.signal,
    );
  return {
    object,
    claim,
    request,
    snapshot,
    readDurableAccountIntent,
    markDeleting,
    recordAbsence,
    writes,
    remove,
    verify,
    controller,
    run,
  };
}
test('derives the original key, marks before external work and rechecks before recording', async () => {
  const f = fixture();
  expect(await f.run()).toBe('absence-recorded');
  expect(f.remove).toHaveBeenCalledWith(f.object, f.request.attemptId, f.controller.signal);
  expect(f.markDeleting).toHaveBeenCalledTimes(1);
  expect(f.readDurableAccountIntent).toHaveBeenCalledTimes(3);
  expect(f.recordAbsence).toHaveBeenCalledTimes(1);
});
test('never accepts a key or a different durable attempt from the job', async () => {
  const f = fixture();
  for (const change of [
    { key: f.object.key },
    { objectId: randomUUID() },
    { attemptId: randomUUID() },
    { intent: { ...f.request.intent, accountId: randomUUID() } },
  ]) {
    expect(await f.run({ ...f.request, ...change })).toBe('pending');
  }
  expect(f.markDeleting).not.toHaveBeenCalled();
  expect(f.remove).not.toHaveBeenCalled();
});
test.each([
  { files: 1 },
  { reservations: 1 },
  { marks: 1 },
  { attempts: 1 },
  { finals: 1 },
  { inventoryComplete: false },
  { writesClosed: false },
  { key: 'wrong' },
  { kind: 'MARK' },
  { due: false },
  { files: undefined },
])('blocks unsafe inventory %j', async (change) => {
  const f = fixture();
  Object.assign(f.snapshot, change);
  expect(await f.run()).toBe('pending');
  expect(f.markDeleting).not.toHaveBeenCalled();
  expect(f.remove).not.toHaveBeenCalled();
});
test('lost mark acknowledgement or lost independent intent prevents removal', async () => {
  const f = fixture();
  f.markDeleting.mockRejectedValueOnce(Error('unknown commit'));
  expect(await f.run()).toBe('pending');
  f.readDurableAccountIntent.mockResolvedValueOnce(f.request.intent).mockResolvedValueOnce(null);
  expect(await f.run()).toBe('pending');
  expect(f.remove).not.toHaveBeenCalled();
});
test('rechecks after provider wait and after absence verification', async () => {
  const f = fixture();
  f.writes.mockImplementationOnce(async () => {
    f.snapshot.files = 1;
    return 'settled';
  });
  expect(await f.run()).toBe('pending');
  expect(f.remove).not.toHaveBeenCalled();
  f.snapshot.files = 0;
  f.verify.mockImplementationOnce(async () => {
    f.snapshot.binding.attemptId = randomUUID();
    return 'absent-all-versions';
  });
  expect(await f.run()).toBe('pending');
  expect(f.recordAbsence).not.toHaveBeenCalled();
});
test('uncertain removal, late write, retained versions and lost commit remain retryable', async () => {
  const f = fixture();
  f.remove.mockRejectedValueOnce(Error('timeout'));
  expect(await f.run()).toBe('pending');
  f.writes.mockResolvedValueOnce('settled').mockResolvedValueOnce('unknown');
  expect(await f.run()).toBe('pending');
  f.verify.mockResolvedValueOnce('present').mockResolvedValueOnce('unknown');
  expect(await f.run()).toBe('pending');
  expect(await f.run()).toBe('pending');
  expect(f.recordAbsence).not.toHaveBeenCalled();
  f.recordAbsence.mockRejectedValueOnce(Error('uncertain'));
  expect(await f.run()).toBe('pending');
  expect(await f.run()).toBe('absence-recorded');
  expect(f.markDeleting).toHaveBeenCalledTimes(1);
});
test('cancellation during provider verification cannot record completion', async () => {
  const f = fixture();
  f.verify.mockImplementationOnce(async () => {
    f.controller.abort();
    return 'absent-all-versions';
  });
  expect(await f.run()).toBe('pending');
  expect(f.recordAbsence).not.toHaveBeenCalled();
});

test.each(['0', '01', '-1', '18446744073709551616', '1.5'])(
  'refuses malformed fence %s',
  async (fence) => {
    const f = fixture();
    f.claim.fence = fence;
    f.snapshot.claim.fence = fence;
    expect(await f.run()).toBe('pending');
    expect(f.markDeleting).not.toHaveBeenCalled();
    expect(f.remove).not.toHaveBeenCalled();
  },
);
test.each([{ jobId: randomUUID() }, { owner: 'other' }, { fence: '9007199254740993' }])(
  'rejects stale ownership %j before marking',
  async (change) => {
    const f = fixture();
    Object.assign(f.snapshot.claim, change);
    expect(await f.run()).toBe('pending');
    expect(f.markDeleting).not.toHaveBeenCalled();
    expect(f.remove).not.toHaveBeenCalled();
  },
);
test('rejects expiry during settlement and takeover after removal, then resumes under the new lease', async () => {
  const f = fixture();
  f.writes.mockImplementationOnce(async () => {
    f.snapshot.leaseActive = false;
    return 'settled';
  });
  expect(await f.run()).toBe('pending');
  expect(f.remove).not.toHaveBeenCalled();
  f.snapshot.leaseActive = true;
  f.verify.mockImplementationOnce(async () => {
    f.snapshot.claim = { ...f.claim, owner: 'worker-2', fence: '9007199254740993' };
    return 'absent-all-versions';
  });
  expect(await f.run()).toBe('pending');
  expect(f.recordAbsence).not.toHaveBeenCalled();
  Object.assign(f.claim, f.snapshot.claim);
  expect(await f.run()).toBe('absence-recorded');
  expect(f.markDeleting).toHaveBeenCalledTimes(1);
  expect(f.recordAbsence).toHaveBeenCalledTimes(1);
});

test('does not record provider absence after independent intent evidence changes', async () => {
  const f = fixture();
  f.verify.mockImplementationOnce(async () => {
    f.readDurableAccountIntent.mockResolvedValueOnce({
      ...f.request.intent,
      preparedAt: new Date(Date.parse(f.request.intent.preparedAt) + 1).toISOString(),
    });
    return 'absent-all-versions';
  });

  expect(await f.run()).toBe('pending');
  expect(f.remove).toHaveBeenCalledTimes(1);
  expect(f.recordAbsence).not.toHaveBeenCalled();
});
