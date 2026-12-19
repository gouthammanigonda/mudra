import { sql } from 'kysely';
import type { createUploadFingerprinter } from '../../domains/documents/upload-idempotency.js';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import {
  accountDeletionIntentSchema,
  type AccountDeletionIntent,
} from '../recovery/recovery-ledger.js';

import { requireFencedDocumentCleanup } from './document-cleanup-inspection.js';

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

  async function lockOwned(scope: AccountAuthorityScope, record: AccountDeletionIntent) {
    const { db } = scope;
    const intent = accountDeletionIntentSchema.parse(record);
    const { accountId } = intent;
    await requireFencedDocumentCleanup(scope, intent);

    // All applicable documents are still attached. Lock in deterministic ID order
    // before replay rows. No storage I/O or external calls in this transaction.
    const owned = await sql<{ id: string }>`SELECT id FROM document
      WHERE owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId}
      ORDER BY id FOR UPDATE`.execute(db);
    return { intent, documents: owned.rows };
  }

  async function remove(scope: AccountAuthorityScope, record: AccountDeletionIntent) {
    const { db } = scope;
    const { intent, documents } = await lockOwned(scope, record);
    const { accountId } = intent;
    for (const { id } of documents) {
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
  }

  // Read-only contribution to the existing identity cleanup readiness callback.
  // Requires the same independent intent, account transaction, complete retained
  // key inventory and still-attached documents as remove(). No true result is a
  // deletion permit: provider settlement, other domains and historical scopes
  // remain separate. In particular absence after detachment proves nothing.
  async function inspect(scope: AccountAuthorityScope, record: AccountDeletionIntent) {
    const { db } = scope;
    const { intent, documents } = await lockOwned(scope, record);
    const { accountId } = intent;
    const pending = await sql`SELECT id FROM upload_reservation
      WHERE owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId}
      LIMIT 1 FOR UPDATE`.execute(db);
    let hasPendingReservations = pending.rows.length !== 0;
    for (const { id } of documents) {
      const rows = await sql`SELECT id FROM upload_reservation
        WHERE document_id = ${id} LIMIT 1 FOR UPDATE`.execute(db);
      hasPendingReservations ||= rows.rows.length !== 0;
    }

    let hasScopedReplayRecords = false;
    let hasResidualDocumentReplayReferences = false;
    for (const { id } of documents) {
      // Includes foreign or unknown operation/scope references, never deletes them.
      const references = await sql`SELECT id FROM idempotency_record
        WHERE document_id = ${id} LIMIT 1 FOR UPDATE`.execute(db);
      hasResidualDocumentReplayReferences ||= references.rows.length !== 0;
      for (const digest of scopes(accountId, id)) {
        const records = await sql`SELECT id FROM idempotency_record
          WHERE scope_digest = UNHEX(${digest}) AND operation = 'upload-additional'
          LIMIT 1 FOR UPDATE`.execute(db);
        hasScopedReplayRecords ||= records.rows.length !== 0;
      }
    }
    // First-upload replay and pending reservations may exist with no draft yet.
    for (const digest of scopes(accountId, null)) {
      const records = await sql`SELECT id FROM idempotency_record
        WHERE scope_digest = UNHEX(${digest}) AND operation = 'upload-first'
        LIMIT 1 FOR UPDATE`.execute(db);
      hasScopedReplayRecords ||= records.rows.length !== 0;
    }
    return {
      hasAttachedDocuments: documents.length !== 0,
      hasPendingReservations,
      hasScopedReplayRecords,
      hasResidualDocumentReplayReferences,
    } as const;
  }

  // Preserve the current callable transaction participant for existing consumers.
  return Object.assign(remove, { inspect });
}
