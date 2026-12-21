import { sql } from 'kysely';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import type { createThemeFingerprinter } from '../../domains/themes/theme-idempotency.js';
import {
  accountDeletionIntentSchema,
  type AccountDeletionIntent,
} from '../recovery/recovery-ledger.js';

type ScopeDeriver = Pick<ReturnType<typeof createThemeFingerprinter>, 'scopeDigest'>;

// Internal transaction participant, not a deletion entrypoint. The recovery caller
// must confirm durable intent and hold the existing account lock before calling.
export function createThemeCleanup(retained: readonly ScopeDeriver[]) {
  if (retained.length === 0) throw new Error('Theme replay scope inventory unavailable');
  const keys = [...retained];

  function scopes(accountId: string) {
    const digests = [...new Set(keys.map((key) => key.scopeDigest(accountId)))];
    if (digests.some((digest) => !/^[0-9a-f]{64}$/.test(digest))) {
      throw new Error('Invalid theme replay scope');
    }
    return digests;
  }

  async function ready({ db }: AccountAuthorityScope, record: AccountDeletionIntent) {
    const { accountId } = accountDeletionIntentSchema.parse(record);
    const digests = scopes(accountId);
    const preferences = await sql`SELECT user_id FROM theme_preference
      WHERE user_id = ${accountId} AND BINARY user_id = BINARY ${accountId}
      LIMIT 1 FOR UPDATE`.execute(db);
    const themes = await sql`SELECT id FROM custom_theme
      WHERE user_id = ${accountId} AND BINARY user_id = BINARY ${accountId}
      LIMIT 1 FOR UPDATE`.execute(db);
    if (preferences.rows.length || themes.rows.length) return false;
    for (const digest of digests) {
      const records = await sql`SELECT id FROM idempotency_record
        WHERE scope_digest = UNHEX(${digest})
          AND operation IN ('theme-create','theme-delete') LIMIT 1 FOR UPDATE`.execute(db);
      if (records.rows.length) return false;
    }
    return true;
  }

  async function remove(scope: AccountAuthorityScope, record: AccountDeletionIntent) {
    const intent = accountDeletionIntentSchema.parse(record);
    const { accountId } = intent;
    const { db } = scope;
    const digests = scopes(accountId);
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

    // Preference references the custom theme; identity remains owned by recovery.
    await sql`DELETE FROM theme_preference
      WHERE user_id = ${accountId} AND BINARY user_id = BINARY ${accountId}`.execute(db);
    await sql`DELETE FROM custom_theme
      WHERE user_id = ${accountId} AND BINARY user_id = BINARY ${accountId}`.execute(db);
    for (const digest of digests) {
      const invalid = await sql`SELECT id FROM idempotency_record
        WHERE scope_digest = UNHEX(${digest}) AND operation IN ('theme-create','theme-delete')
          AND document_id IS NOT NULL LIMIT 1 FOR UPDATE`.execute(db);
      if (invalid.rows.length) throw new Error('Unexpected theme replay document reference');
      await sql`DELETE FROM idempotency_record
        WHERE scope_digest = UNHEX(${digest}) AND operation IN ('theme-create','theme-delete')
          AND document_id IS NULL`.execute(db);
    }
    if (!(await ready(scope, intent))) throw new Error('Theme cleanup remains pending');
  }

  // Readiness covers only the supplied verified key inventory, never overall deletion.
  return { remove, ready };
}
