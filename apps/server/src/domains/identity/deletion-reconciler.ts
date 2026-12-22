import type { Pool, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import type { createDeletionRecovery } from './deletion-recovery.js';
import { accountDeletionIntentSchema } from '../../infrastructure/recovery/recovery-ledger.js';

// Private maintenance primitive. No scheduler, public route or provider selection.
// Each pass is bounded and ordered by the immutable, indexed intent ID. Start a
// new sweep after the cursor is exhausted, including any previously pending rows.
const canonicalUuidV4 = z
  .uuidv4()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

export function createDeletionReconciler(
  pool: Pool,
  recovery: Pick<ReturnType<typeof createDeletionRecovery>, 'settleFence'>,
) {
  return async (after: string | null = null, limit = 20) => {
    if (
      (after !== null && !canonicalUuidV4.safeParse(after).success) ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      throw new Error('Invalid deletion reconciliation bounds');

    // mysql2 binds numeric parameters as DOUBLE; MySQL LIMIT requires an integer.
    // Only the validated bounded integer is interpolated; the cursor stays bound.
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT user_id, intent_id,
        CONCAT(LEFT(DATE_FORMAT(prepared_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS prepared_at
       FROM identity_delete_fence
       WHERE intent_id > ?
       ORDER BY intent_id LIMIT ${limit}`,
      [after ?? ''],
    );
    // Validate the whole page before attempting any external write. A malformed
    // record is a maintenance failure, never permission to discard its fence.
    const intents = rows.map((row) =>
      accountDeletionIntentSchema.parse({
        kind: 'account-deletion',
        accountId: row.user_id,
        intentId: row.intent_id,
        preparedAt: row.prepared_at,
      }),
    );
    const counts = { complete: 0, pending: 0, unconfirmed: 0 };
    for (const intent of intents) {
      const outcome = await recovery.settleFence(intent);
      counts[outcome]++;
    }
    return {
      ...counts,
      scanned: intents.length,
      nextCursor: intents.length === limit ? intents.at(-1)!.intentId : null,
    };
  };
}
