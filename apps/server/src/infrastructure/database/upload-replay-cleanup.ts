import { sql } from 'kysely';
import type { createUploadFingerprinter } from '../../domains/documents/upload-idempotency.js';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import {
  accountDeletionIntentSchema,
  type AccountDeletionIntent,
} from '../recovery/recovery-ledger.js';

type ScopeDeriver = Pick<ReturnType<typeof createUploadFingerprinter>, 'scopeDigest'>;

// Transaction participant for existing account-owned documents, before owner
// detachment or parent deletion. Caller confirms independent durable intent,
// complete retained key inventory and holds the existing account transaction.
// This is not document cleanup readiness or an independently callable service.
export function createUploadReplayCleanup(retained: readonly ScopeDeriver[]) {
  if (retained.length === 0) throw new Error('Upload replay scope inventory unavailable');
  const keys = [...retained];

  function scopes(accountId: string, documentId: string | null) {
    const digests = [...new Set(keys.map((key) => key.scopeDigest(accountId, documentId)))];
    if (digests.some((digest) => !/^[0-9a-f]{64}$/.test(digest))) {
      throw new Error('Invalid upload replay scope');
    }
    return digests;
  }

  return async ({ db }: AccountAuthorityScope, record: AccountDeletionIntent) => {
    const intent = accountDeletionIntentSchema.parse(record);
    const { accountId } = intent;
    const fence = await sql<{ intent_id: string; prepared_at: string }>`SELECT intent_id,
      CONCAT(LEFT(DATE_FORMAT(prepared_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS prepared_at
      FROM identity_delete_fence WHERE user_id = ${accountId}
        AND BINARY user_id = BINARY ${accountId} FOR UPDATE`.execute(db);
    const current = fence.rows[0];
    if (
      !current ||
      current.intent_id !== intent.intentId ||
      current.prepared_at !== intent.preparedAt
    ) {
      throw new Error('Matching account deletion fence required');
    }

    // All applicable documents are still attached. Lock in deterministic ID order
    // before replay rows. No storage I/O or external calls in this transaction.
    const owned = await sql<{ id: string }>`SELECT id FROM document
      WHERE owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId}
      ORDER BY id FOR UPDATE`.execute(db);
    for (const { id } of owned.rows) {
      for (const digest of scopes(accountId, id)) {
        const inconsistent = await sql`SELECT id FROM idempotency_record
          WHERE scope_digest = UNHEX(${digest}) AND operation = 'upload-additional'
          AND NOT (document_id <=> ${id}) LIMIT 1 FOR UPDATE`.execute(db);
        if (inconsistent.rows.length) throw new Error('Unexpected upload replay reference');
        await sql`DELETE FROM idempotency_record
          WHERE scope_digest = UNHEX(${digest}) AND operation = 'upload-additional'
            AND document_id = ${id}`.execute(db);
      }
    }
    for (const digest of scopes(accountId, null)) {
      await sql`DELETE FROM idempotency_record
        WHERE scope_digest = UNHEX(${digest}) AND operation = 'upload-first'`.execute(db);
    }
  };
}
