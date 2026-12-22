import { describe, expect, it, vi } from 'vitest';
import { isRetryableMySqlLockError, withDeadlockRetry } from './transaction-retry.js';

const deadlockError = () => Object.assign(new Error('Deadlock found'), { errno: 1213 });
const lockTimeoutError = () =>
  Object.assign(new Error('Lock wait timeout'), { code: 'ER_LOCK_WAIT_TIMEOUT' });

describe('withDeadlockRetry (DOC-018 CON-02)', () => {
  it('recognizes only direct MySQL deadlock and lock-wait timeout errors', () => {
    expect(isRetryableMySqlLockError(deadlockError())).toBe(true);
    expect(isRetryableMySqlLockError(lockTimeoutError())).toBe(true);
    expect(isRetryableMySqlLockError(new Error('wrapped', { cause: deadlockError() }))).toBe(false);
    expect(
      isRetryableMySqlLockError(
        Object.assign(new Error('Connection lost'), { code: 'PROTOCOL_CONNECTION_LOST' }),
      ),
    ).toBe(false);
    expect(isRetryableMySqlLockError(null)).toBe(false);
  });

  it('rejects invalid retry bounds above DOC-018 cap of 2 retries', async () => {
    await expect(withDeadlockRetry(async () => 'ok', { maxRetries: 3 as 2 })).rejects.toThrow(
      RangeError,
    );
    await expect(
      withDeadlockRetry(async () => 'ok', { baseDelayMs: 200, maxDelayMs: 100 }),
    ).rejects.toThrow(RangeError);
  });

  it('retries up to twice with bounded jitter and succeeds without extra attempts', async () => {
    const attempts: number[] = [];
    const result = await withDeadlockRetry(
      async ({ attempt }) => {
        attempts.push(attempt);
        if (attempt === 0) throw deadlockError();
        if (attempt === 1) throw lockTimeoutError();
        return 'committed';
      },
      { baseDelayMs: 1, maxDelayMs: 2, random: () => 0 },
    );
    expect(result).toBe('committed');
    expect(attempts).toEqual([0, 1, 2]);
  });

  it('stops after exactly 3 total executions when lock errors persist', async () => {
    const spy = vi.fn(async () => {
      throw deadlockError();
    });
    await expect(withDeadlockRetry(spy, { baseDelayMs: 0, maxDelayMs: 0 })).rejects.toThrow(
      'Deadlock found',
    );
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('never retries after entering commit phase even on deadlock error code', async () => {
    const spy = vi.fn(async ({ markCommitPhase }) => {
      markCommitPhase();
      throw deadlockError();
    });
    await expect(withDeadlockRetry(spy, { baseDelayMs: 0, maxDelayMs: 0 })).rejects.toThrow(
      'Deadlock found',
    );
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('never retries non-lock errors or aborted signals', async () => {
    const nonLock = vi.fn(async () => {
      throw new Error('Constraint violation');
    });
    await expect(withDeadlockRetry(nonLock)).rejects.toThrow('Constraint violation');
    expect(nonLock).toHaveBeenCalledTimes(1);

    const controller = new AbortController();
    const aborted = vi.fn(async () => {
      controller.abort();
      throw deadlockError();
    });
    await expect(
      withDeadlockRetry(aborted, { signal: controller.signal, baseDelayMs: 10, maxDelayMs: 10 }),
    ).rejects.toThrow('Deadlock found');
    expect(aborted).toHaveBeenCalledTimes(1);
  });
});
