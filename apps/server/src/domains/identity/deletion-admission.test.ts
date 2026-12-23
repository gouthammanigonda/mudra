import { describe, expect, it, vi } from 'vitest';
import { createDeletionAdmission } from './deletion-admission.js';
import type { RateDecision } from './rate-limit.js';

type ReserveFailure = Parameters<typeof createDeletionAdmission>[0]['reserveFailure'];

function setup() {
  const refund = vi.fn(async () => {});
  const reserveFailure = vi.fn<ReserveFailure>(async () => ({
    allowed: true,
    retryAfterSeconds: 0,
    releaseOnSuccess: refund,
  }));
  return { ...createDeletionAdmission({ reserveFailure }), reserveFailure, refund };
}

describe('DEL-P02 durable admission policies', () => {
  it('reserves the approved IP, account short and account daily limits', async () => {
    const { reserveIssue, reserveFailure, refund } = setup();
    const result = await reserveIssue('192.0.2.1', 'fixture-account');
    expect(result.allowed).toBe(true);
    const calls = reserveFailure.mock.calls.map(([policy, scope]) => {
      return [policy.limit, policy.windowSeconds, scope];
    });
    expect(calls).toEqual([
      [30, 900, ['192.0.2.1']],
      [3, 900, ['fixture-account']],
      [10, 86400, ['fixture-account']],
    ]);
    expect(refund).not.toHaveBeenCalled();
  });

  it('refunds earlier reservations on a known denial but retains its retry delay', async () => {
    const { reserveIssue, reserveFailure, refund } = setup();
    const denied: RateDecision = { allowed: false, retryAfterSeconds: 23 };
    reserveFailure.mockResolvedValueOnce({
      allowed: true,
      retryAfterSeconds: 0,
      releaseOnSuccess: refund,
    });
    reserveFailure.mockResolvedValueOnce(denied);
    expect(await reserveIssue('192.0.2.1', 'fixture-account')).toEqual(denied);
    expect(reserveFailure).toHaveBeenCalledTimes(2);
    expect(refund).toHaveBeenCalledTimes(1);
  });

  it('keeps an account-wide failure scope across addresses and reissues', async () => {
    const { reserveProof, reserveFailure } = setup();
    await reserveProof('192.0.2.1', 'fixture-account');
    await reserveProof('2001:db8::1', 'fixture-account');
    expect(reserveFailure.mock.calls[0]).toEqual(reserveFailure.mock.calls[1]);
    expect(reserveFailure.mock.calls[0]).toEqual([
      { name: 'delete-proof-account-v1', limit: 5, windowSeconds: 900 },
      ['fixture-account'],
    ]);
  });

  it('rejects invalid scopes and never treats unavailable counters as admission', async () => {
    const { reserveIssue, reserveProof, reserveFailure } = setup();
    await expect(reserveIssue('invalid', 'fixture-account')).rejects.toThrow();
    await expect(reserveProof('192.0.2.1', '')).rejects.toThrow();
    expect(reserveFailure).not.toHaveBeenCalled();
    reserveFailure.mockRejectedValueOnce(new Error('Counter unavailable'));
    await expect(reserveProof('192.0.2.1', 'fixture-account')).rejects.toThrow();
  });
});
