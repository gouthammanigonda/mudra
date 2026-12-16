import { randomUUID } from 'node:crypto';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2';
import {
  lockAccountRow,
  withAccountAuthority,
  withAccountTransaction,
  type AccountAuthorityScope,
} from './account-authority.js';
import { readLockedSessionClock, type SessionIdentity } from './session-activity.js';
import {
  accountDeletionIntentSchema,
  type AccountDeletionIntent,
} from '../../infrastructure/recovery/recovery-ledger.js';

type Connection = AccountAuthorityScope['connection'];

async function insertFence(connection: Connection, intent: AccountDeletionIntent) {
  const [inserted] = await connection.execute<ResultSetHeader>(
    'INSERT INTO identity_delete_fence (user_id, intent_id, prepared_at) VALUES (?, ?, ?)',
    [intent.accountId, intent.intentId, intent.preparedAt.slice(0, -1).replace('T', ' ')],
  );
  if (inserted.affectedRows !== 1) throw new Error('Account fence was not recorded');
}

async function revokeAccountSessions(connection: Connection, userId: string) {
  await connection.execute('DELETE FROM session WHERE userId = ? AND BINARY userId = BINARY ?', [
    userId,
    userId,
  ]);
}

export async function prepareDeletionFence(
  pool: Pool,
  session: SessionIdentity,
  verifyAndConsumeProof: (scope: AccountAuthorityScope) => Promise<boolean>,
): Promise<AccountDeletionIntent | null> {
  // Roll back a matched proof if its session expires before the fence commits.
  const expiredAfterProof = new Error('Session expired during deletion proof');
  try {
    const prepared = await withAccountAuthority(
      pool,
      { userId: session.userId, session, googleAccountLock: true },
      async (scope) => {
        const { connection } = scope;
        if (!(await verifyAndConsumeProof(scope))) return null;
        if (!(await readLockedSessionClock(connection, session))) throw expiredAfterProof;
        const [clock] = await connection.execute<RowDataPacket[]>(
          "SELECT CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS now",
        );
        const intent = accountDeletionIntentSchema.parse({
          kind: 'account-deletion',
          accountId: session.userId,
          intentId: randomUUID(),
          preparedAt: clock[0]?.now,
        });
        await insertFence(connection, intent);
        await revokeAccountSessions(connection, intent.accountId);
        return intent;
      },
    );
    return prepared.kind === 'authorized' ? prepared.value : null;
  } catch (error) {
    if (error === expiredAfterProof) return null;
    throw error;
  }
}

// Use only during isolated restore after independently confirming the intent.
export async function reapplyConfirmedDeletionFence(pool: Pool, record: AccountDeletionIntent) {
  const intent = accountDeletionIntentSchema.parse(record);
  return withAccountTransaction(
    pool,
    { userId: intent.accountId, googleAccountLock: true },
    async ({ connection }) => {
      await connection.execute(
        'SELECT id FROM session WHERE userId = ? AND BINARY userId = BINARY ? FOR UPDATE',
        [intent.accountId, intent.accountId],
      );
      if (!(await lockAccountRow(connection, intent.accountId))) return;
      const [fences] = await connection.execute<RowDataPacket[]>(
        `SELECT intent_id, CONCAT(LEFT(DATE_FORMAT(prepared_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS prepared_at
         FROM identity_delete_fence WHERE user_id = ? FOR UPDATE`,
        [intent.accountId],
      );
      const existing = fences[0];
      if (!existing) {
        await insertFence(connection, intent);
      } else if (
        existing.intent_id !== intent.intentId ||
        existing.prepared_at !== intent.preparedAt
      ) {
        throw new Error('Conflicting restored account fence');
      }
      await revokeAccountSessions(connection, intent.accountId);
    },
  );
}
