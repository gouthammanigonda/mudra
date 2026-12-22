import { setTimeout as delay } from 'node:timers/promises';
import type { Pool } from 'mysql2';
import {
  lockUnfencedAccount,
  type AccountAuthorityScope,
} from '../../domains/identity/account-authority.js';
import { withPinnedIdentityConnection } from '../../domains/identity/pinned-identity-connection.js';
import type { SessionIdentity } from '../../domains/identity/session-activity.js';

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
   * Call only after ROLLBACK resolves cleanly. Without confirmed rollback,
   * no retry is attempted even for MySQL 1205/1213 errors.
   */
  markRollbackConfirmed(): void;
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
 * Opt-in DOC-018 CON-02 bounded retry wrapper for full transactions that confirm
 * rollback before throwing. Never wraps external side effects or retries after commit begins.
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
    let rollbackConfirmed = false;
    try {
      return await work({
        attempt,
        markRollbackConfirmed() {
          rollbackConfirmed = true;
        },
        markCommitPhase() {
          commitPhaseEntered = true;
        },
      });
    } catch (error) {
      // Fail closed unless rollback succeeded, commit has not started, and budget remains.
      if (
        !rollbackConfirmed ||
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

/**
 * Runs a pure-DB account transaction with DOC-018 CON-02 deadlock/lock-wait retry.
 * Each attempt uses a fresh pinned connection, confirms rollback before retry, and
 * never retries errors raised during or after COMMIT.
 */
export async function withRetryableAccountTransaction<T>(
  pool: Pool,
  account: { userId: string; googleAccountLock?: true; isolationLevel?: 'READ COMMITTED' },
  work: (scope: AccountAuthorityScope) => Promise<T>,
  options: DeadlockRetryOptions = {},
): Promise<T> {
  return withDeadlockRetry(
    async ({ markCommitPhase, markRollbackConfirmed }) =>
      withPinnedIdentityConnection(pool, async (scope) => {
        const { connection, lock } = scope;
        if (account.googleAccountLock) await lock('mudra-google-accounts');
        await lock('mudra-identity-recovery:' + account.userId);
        // DB-06 Phase 1: apply next-transaction isolation before opening the transaction.
        if (account.isolationLevel === 'READ COMMITTED') {
          await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
        }
        await connection.beginTransaction();
        try {
          const value = await work(scope);
          markCommitPhase();
          await connection.commit();
          return value;
        } catch (error) {
          await connection.rollback();
          markRollbackConfirmed();
          throw error;
        }
      }),
    options,
  );
}

/**
 * Authorized pure-DB variant of withAccountAuthority with bounded CON-02 lock retry.
 * Callers must perform no external I/O or non-idempotent argument mutation inside work.
 */
export async function withRetryableAccountAuthority<T>(
  pool: Pool,
  account: {
    userId: string;
    session?: SessionIdentity;
    googleAccountLock?: true;
    isolationLevel?: 'READ COMMITTED';
  },
  work: (scope: AccountAuthorityScope) => Promise<T>,
  options: DeadlockRetryOptions = {},
): Promise<{ kind: 'denied' } | { kind: 'authorized'; value: T }> {
  return withRetryableAccountTransaction(
    pool,
    account,
    async (scope) => {
      if (!(await lockUnfencedAccount(scope.connection, account.userId, account.session))) {
        return { kind: 'denied' };
      }
      return { kind: 'authorized', value: await work(scope) };
    },
    options,
  );
}
