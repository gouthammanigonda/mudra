import { setTimeout as delay } from 'node:timers/promises';

const retryableErrno = new Set([1205, 1213]);
const retryableCodes = new Set(['ER_LOCK_WAIT_TIMEOUT', 'ER_LOCK_DEADLOCK']);

export type DeadlockRetryOptions = Readonly<{
  /** DOC-018 CON-02 caps transaction retries at 2 attempts (3 total executions). */
  maxRetries?: 0 | 1 | 2;
  baseDelayMs?: number;
  maxDelayMs?: number;
  signal?: AbortSignal;
  random?: () => number;
}>;

export type RetryAttemptContext = Readonly<{
  /** Zero-based attempt number: 0 initial, 1 first retry, 2 second retry. */
  attempt: number;
  /**
   * Call immediately before COMMIT or any non-idempotent final boundary.
   * Once entered, no error is retried because commit outcome may be unknown.
   */
  markCommitPhase(): void;
}>;

/**
 * Matches only direct MySQL deadlock (1213) and lock-wait timeout (1205) errors.
 * Wrapped errors and connection drops are excluded so ambiguous outcomes fail closed.
 */
export function isRetryableMySqlLockError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { errno?: unknown; code?: unknown };
  return (
    (typeof candidate.errno === 'number' && retryableErrno.has(candidate.errno)) ||
    (typeof candidate.code === 'string' && retryableCodes.has(candidate.code))
  );
}

/**
 * Opt-in DOC-018 CON-02 bounded retry wrapper for full transactions that roll back
 * before throwing. Never wraps external side effects or retries after commit begins.
 */
export async function withDeadlockRetry<T>(
  work: (context: RetryAttemptContext) => Promise<T>,
  options: DeadlockRetryOptions = {},
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 10;
  const maxDelayMs = options.maxDelayMs ?? 100;
  const random = options.random ?? Math.random;
  if (
    !Number.isInteger(maxRetries) ||
    maxRetries < 0 ||
    maxRetries > 2 ||
    !Number.isInteger(baseDelayMs) ||
    baseDelayMs < 0 ||
    baseDelayMs > 5000 ||
    !Number.isInteger(maxDelayMs) ||
    maxDelayMs < baseDelayMs ||
    maxDelayMs > 5000
  ) {
    throw new RangeError('Invalid deadlock retry settings');
  }

  for (let attempt = 0; ; attempt++) {
    options.signal?.throwIfAborted();
    let commitPhaseEntered = false;
    try {
      return await work({
        attempt,
        markCommitPhase() {
          commitPhaseEntered = true;
        },
      });
    } catch (error) {
      // Never retry an uncertain commit outcome, non-lock error, abort or exhausted budget.
      if (
        commitPhaseEntered ||
        !isRetryableMySqlLockError(error) ||
        attempt >= maxRetries ||
        options.signal?.aborted
      ) {
        throw error;
      }
      const ceiling = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const sample = random();
      const bounded = Number.isFinite(sample) ? Math.min(1, Math.max(0, sample)) : 1;
      const waitMs = Math.floor(bounded * ceiling);
      if (waitMs > 0) {
        await delay(waitMs, undefined, { signal: options.signal });
      }
    }
  }
}
