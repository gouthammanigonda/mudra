import type { Pool, PoolConnection, RowDataPacket } from 'mysql2';
import { withPinnedIdentityConnection } from './pinned-identity-connection.js';
import { lockSession, readLockedSessionClock, type SessionIdentity } from './session-activity.js';

export type AccountAuthorityScope = Parameters<
  Parameters<typeof withPinnedIdentityConnection>[1]
>[0];
type Connection = Pick<ReturnType<PoolConnection['promise']>, 'execute'>;

export async function lockAccountRow(connection: Connection, userId: string): Promise<boolean> {
  const [users] = await connection.execute<RowDataPacket[]>(
    'SELECT id FROM `user` WHERE id = ? AND BINARY id = BINARY ? FOR UPDATE',
    [userId, userId],
  );
  return users.length === 1;
}

// Called inside the pinned transaction after taking the per-account recovery lock.
export async function lockUnfencedAccount(
  connection: Connection,
  userId: string,
  session?: SessionIdentity,
): Promise<boolean> {
  if (session && (session.userId !== userId || !(await lockSession(connection, session))))
    return false;

  if (!(await lockAccountRow(connection, userId))) return false;
  const [fences] = await connection.execute<RowDataPacket[]>(
    'SELECT user_id FROM identity_delete_fence WHERE user_id = ? FOR UPDATE',
    [userId],
  );
  return (
    fences.length === 0 &&
    (!session || (await readLockedSessionClock(connection, session)) !== null)
  );
}

export async function withAccountTransaction<T>(
  pool: Pool,
  account: { userId: string; googleAccountLock?: true; isolationLevel?: 'READ COMMITTED' },
  work: (scope: AccountAuthorityScope) => Promise<T>,
): Promise<T> {
  return withPinnedIdentityConnection(pool, async (scope) => {
    const { connection, lock } = scope;
    if (account.googleAccountLock) await lock('mudra-google-accounts');
    await lock('mudra-identity-recovery:' + account.userId);
    // DB-06 Phase 1: set next-transaction isolation strictly before beginTransaction().
    if (account.isolationLevel === 'READ COMMITTED') {
      await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    }
    await connection.beginTransaction();
    try {
      const value = await work(scope);
      await connection.commit();
      return value;
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  });
}

export async function withAccountAuthority<T>(
  pool: Pool,
  account: {
    userId: string;
    session?: SessionIdentity;
    googleAccountLock?: true;
    isolationLevel?: 'READ COMMITTED';
  },
  work: (scope: AccountAuthorityScope) => Promise<T>,
): Promise<{ kind: 'denied' } | { kind: 'authorized'; value: T }> {
  return withAccountTransaction(pool, account, async (scope) => {
    if (!(await lockUnfencedAccount(scope.connection, account.userId, account.session))) {
      return { kind: 'denied' };
    }
    return { kind: 'authorized', value: await work(scope) };
  });
}
