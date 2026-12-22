import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { createSettlementJobRunner } from './run-settlement-job.js';
import type { CleanupAttempt } from './object-settlement.js';

const selection = { jobId: randomUUID(), intentId: randomUUID(), owner: 'worker-1' };
const attempt: CleanupAttempt = {
  attemptId: selection.jobId,
  objectId: randomUUID(),
  intent: {
    kind: 'account-deletion',
    accountId: 'synthetic-account',
    intentId: selection.intentId,
    preparedAt: '2026-12-22T00:00:00.000Z',
  },
};
const claim = { jobId: selection.jobId, owner: selection.owner, fence: '1' };

it('leaves a claim pending when the runner stops before settlement starts', async () => {
  const controller = new AbortController();
  const settle = vi.fn(async () => 'absence-recorded' as const);
  const run = createSettlementJobRunner(async () => {
    controller.abort();
    return { attempt, claim };
  }, settle);

  expect(await run(selection, controller.signal)).toBe('pending');
  expect(settle).not.toHaveBeenCalled();
});

it('rejects a mismatched claim or a caller-supplied storage key', async () => {
  const settle = vi.fn(async () => 'absence-recorded' as const);
  const take = vi.fn(async () => ({ attempt, claim: { ...claim, owner: 'other-worker' } }));
  const run = createSettlementJobRunner(take, settle);
  const signal = new AbortController().signal;

  expect(await run({ ...selection, objectKey: 'untrusted' }, signal)).toBe('pending');
  expect(take).not.toHaveBeenCalled();
  expect(await run(selection, signal)).toBe('pending');
  expect(settle).not.toHaveBeenCalled();
});
