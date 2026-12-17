import { sql } from 'kysely';
import { z } from 'zod';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import {
  verifyObjectIdentity,
  type ObjectKind,
} from '../../domains/documents/private-object.js';
import {
  accountDeletionIntentSchema,
  type AccountDeletionIntent,
} from '../recovery/recovery-ledger.js';

// Internal participants only: caller has confirmed independent intent and holds
// the existing account transaction. No external calls or deletion authority.
export async function requireFencedDocumentCleanup(
  { db }: AccountAuthorityScope,
  record: AccountDeletionIntent,
) {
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
}

// Bounded snapshot for one still-attached draft. This is not a storage delete
// permit: a later transaction must reacquire locks and recheck all references.
// Preserve every reservation even if expired (PUT outcome may be uncertain).
export async function inspectFencedDraftCleanup(
  scope: AccountAuthorityScope,
  record: AccountDeletionIntent,
  documentId: string,
) {
  const intent = accountDeletionIntentSchema.parse(record);
  const id = z.uuidv4().parse(documentId);
  const { db } = scope;
  const { accountId } = intent;
  await requireFencedDocumentCleanup(scope, intent);
  const document = await sql`SELECT id FROM document WHERE id = ${id}
    AND owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId}
    AND status = 'DRAFT' AND activated_at IS NULL FOR UPDATE`.execute(db);
  if (document.rows.length !== 1) return { kind: 'unavailable' } as const;
  const reservations = await sql`SELECT id FROM upload_reservation
    WHERE (owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId})
      OR document_id = ${id} LIMIT 1 FOR UPDATE`.execute(db);
  const files = await sql<{ object_id: string }>`SELECT object_id FROM document_file
    WHERE document_id = ${id} ORDER BY id LIMIT 11 FOR UPDATE`.execute(db);
  if (files.rows.length > 10) throw new Error('Draft file inventory exceeds approved bound');
  const objectIds = [...new Set(files.rows.map(({ object_id }) => object_id))].sort();
  const shared: string[] = [];
  const exclusive: string[] = [];
  const unresolved: string[] = [];
  for (const objectId of objectIds) {
    const result = await sql<{ id: string; object_key: string; kind: ObjectKind; state: string }>`
      SELECT id, object_key, kind, state FROM storage_object WHERE id = ${objectId} FOR UPDATE`.execute(
      db,
    );
    const object = result.rows[0];
    if (!object) throw new Error('Missing draft storage object');
    verifyObjectIdentity({ id: object.id, key: object.object_key, kind: object.kind });
    if (object.kind !== 'ORIGINAL' || object.state !== 'VERIFIED') {
      unresolved.push(objectId);
      continue;
    }
    const pending = await sql`SELECT id FROM upload_reservation
      WHERE object_id = ${objectId} LIMIT 1 FOR UPDATE`.execute(db);
    if (pending.rows.length) {
      unresolved.push(objectId);
      continue;
    }
    const other = await sql`SELECT id FROM document_file
      WHERE object_id = ${objectId} AND document_id <> ${id} LIMIT 1 FOR UPDATE`.execute(db);
    (other.rows.length ? shared : exclusive).push(objectId);
  }
  const replay = await sql`SELECT id FROM idempotency_record
    WHERE document_id = ${id} LIMIT 1 FOR UPDATE`.execute(db);
  return {
    kind: 'inspected',
    hasPendingReservation: reservations.rows.length !== 0,
    hasReplayReference: replay.rows.length !== 0,
    shared,
    exclusive,
    unresolved,
  } as const;
}
