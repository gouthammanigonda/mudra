import type { Pool, RowDataPacket } from 'mysql2';
import {
  lockAccountRow,
  withAccountTransaction,
  type AccountAuthorityScope,
} from './account-authority.js';
import {
  accountDeletionIntentSchema,
  type AccountDeletionIntent,
  type IndependentRecoveryLedger,
} from '../../infrastructure/recovery/recovery-ledger.js';

type IdentityCleanupResult = 'identity-rows-removed' | 'pending';

// Internal identity-row slice, not overall deletion completion. Production
// composition must establish cross-domain and OAuth readiness in this transaction.
export function createIdentityCleanup(
  pool: Pool,
  ledger: Pick<IndependentRecoveryLedger, 'readDurableAccountIntent'>,
  ready: (scope: AccountAuthorityScope, intent: AccountDeletionIntent) => Promise<boolean>,
) {
  return async (record: AccountDeletionIntent): Promise<IdentityCleanupResult> => {
    const intent = accountDeletionIntentSchema.parse(record);
    // Independent IO is outside all account and database locks.
    try {
      const actual = accountDeletionIntentSchema.parse(
        await ledger.readDurableAccountIntent(intent.intentId),
      );
      if (
        actual.intentId !== intent.intentId ||
        actual.accountId !== intent.accountId ||
        actual.preparedAt !== intent.preparedAt
      )
        return 'pending';
    } catch {
      return 'pending';
    }

    return withAccountTransaction(
      pool,
      { userId: intent.accountId, googleAccountLock: true },
      async (scope): Promise<IdentityCleanupResult> => {
        const { connection } = scope;
        const exact = [intent.accountId, intent.accountId];
        await connection.execute(
          'SELECT id FROM session WHERE userId = ? AND BINARY userId = BINARY ? FOR UPDATE',
          exact,
        );
        const hasUser = await lockAccountRow(connection, intent.accountId);
        const [fences] = await connection.execute<RowDataPacket[]>(
          `SELECT intent_id,
             CONCAT(LEFT(DATE_FORMAT(prepared_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS prepared_at
           FROM identity_delete_fence
           WHERE user_id = ? AND BINARY user_id = BINARY ? FOR UPDATE`,
          exact,
        );
        const fence = fences[0];
        if (
          (hasUser && !fence) ||
          (fence &&
            (fence.intent_id !== intent.intentId || fence.prepared_at !== intent.preparedAt))
        )
          return 'pending';
        // Read-only prerequisite check; no external IO or mutations in the callback.
        if (!(await ready(scope, intent))) return 'pending';

        await connection.execute(
          'DELETE FROM session WHERE userId = ? AND BINARY userId = BINARY ?',
          exact,
        );
        // Remove personal data from Mudra's existing account-bound link proof,
        // retaining its consumed state marker until normal expiry. Never touch
        // ordinary Google authorization or another account's pending link.
        await connection.execute(
          `UPDATE verification SET value = 'null'
           WHERE identifier LIKE 'mudra:google-link:%'
             AND BINARY LEFT(identifier, 18) = BINARY 'mudra:google-link:'
             AND BINARY JSON_UNQUOTE(JSON_EXTRACT(
               CASE WHEN JSON_VALID(value) THEN value ELSE 'null' END, '$.userId'
             )) = BINARY ?`,
          [intent.accountId],
        );
        // Pinned Better Auth reset records only; never delete arbitrary state by email.
        await connection.execute(
          `DELETE FROM verification WHERE identifier LIKE 'reset-password:%'
           AND BINARY LEFT(identifier, 15) = BINARY 'reset-password:'
           AND BINARY value = BINARY ?`,
          [intent.accountId],
        );
        await connection.execute(
          'DELETE FROM identity_token_gate WHERE user_id = ? AND BINARY user_id = BINARY ?',
          exact,
        );
        await connection.execute(
          'DELETE FROM identity_delete_challenge WHERE user_id = ? AND BINARY user_id = BINARY ?',
          exact,
        );
        await connection.execute(
          'DELETE FROM account WHERE userId = ? AND BINARY userId = BINARY ?',
          exact,
        );
        await connection.execute(
          'DELETE FROM identity_delete_fence WHERE user_id = ? AND BINARY user_id = BINARY ?',
          exact,
        );
        // Remaining RESTRICT references abort and roll back the entire slice.
        await connection.execute('DELETE FROM `user` WHERE id = ? AND BINARY id = BINARY ?', exact);
        return 'identity-rows-removed';
      },
    );
  };
}
