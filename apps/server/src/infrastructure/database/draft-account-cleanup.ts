import { sql } from 'kysely';
import { draftId } from '../../domains/documents/draft.js';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import { requireFencedDocumentCleanup } from './document-cleanup-inspection.js';
import {
  accountDeletionIntentSchema,
  type AccountDeletionIntent,
} from '../recovery/recovery-ledger.js';

export const draftCleanupTables = ['recipient', 'radio_group', 'field'] as const;

// Internal recovery participant. The caller confirms independent intent before acquiring locks.
export async function removeFencedDraftConfiguration(
  scope: AccountAuthorityScope,
  record: AccountDeletionIntent,
  documentId: string,
) {
  const intent = accountDeletionIntentSchema.parse(record);
  const id = draftId.parse(documentId);
  await requireFencedDocumentCleanup(scope, intent);
  const document = await sql`SELECT id FROM document WHERE id=${id}
    AND BINARY owner_id=BINARY ${intent.accountId} AND status='DRAFT'
    AND activated_at IS NULL AND purge_started_at IS NULL FOR UPDATE`.execute(scope.db);
  if (document.rows.length !== 1) return 'unavailable';

  // The parent cleanup still owns replay, files, pages and physical object settlement.
  for (const table of ['field', 'radio_group', 'recipient'] as const) {
    await sql`DELETE FROM ${sql.table(table)} WHERE document_id=${id}`.execute(scope.db);
  }
  return 'cleared';
}

export async function detachFencedRecipientBindings(
  scope: AccountAuthorityScope,
  record: AccountDeletionIntent,
) {
  const intent = accountDeletionIntentSchema.parse(record);
  await requireFencedDocumentCleanup(scope, intent);
  const invalid = await sql`SELECT id FROM recipient WHERE linked_user_id=${intent.accountId}
    AND BINARY linked_user_id=BINARY ${intent.accountId}
    AND account_binding_state<>'LINKED' LIMIT 1 FOR UPDATE`.execute(scope.db);
  if (invalid.rows.length) throw Error('Recipient binding requires reconciliation');

  // Bound lock work per recovery pass. Readiness stays false until every exact link is gone.
  await sql`UPDATE recipient SET linked_user_id=NULL,account_binding_state='DETACHED'
    WHERE linked_user_id=${intent.accountId} AND BINARY linked_user_id=BINARY ${intent.accountId}
    AND account_binding_state='LINKED' ORDER BY id LIMIT 100`.execute(scope.db);
}

// Readiness for these draft tables only. The caller must compose the other domains.
export async function draftAccountCleanupReady(
  { db }: AccountAuthorityScope,
  record: AccountDeletionIntent,
) {
  const { accountId } = accountDeletionIntentSchema.parse(record);
  const binding = await sql`SELECT id FROM recipient WHERE linked_user_id=${accountId}
    AND BINARY linked_user_id=BINARY ${accountId} LIMIT 1 FOR UPDATE`.execute(db);
  if (binding.rows.length) return false;

  for (const table of draftCleanupTables) {
    const attached = await sql`SELECT child.id FROM ${sql.table(table)} child
      JOIN document d ON d.id=child.document_id
      WHERE d.owner_id=${accountId} AND BINARY d.owner_id=BINARY ${accountId}
      AND d.status='DRAFT' LIMIT 1 FOR UPDATE`.execute(db);
    if (attached.rows.length) return false;
  }
  return true;
}
