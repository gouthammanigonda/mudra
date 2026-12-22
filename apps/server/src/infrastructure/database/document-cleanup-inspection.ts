import { sql } from 'kysely';
import { z } from 'zod';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import {
  verifyObjectIdentity,
  verifyObjectReceipt,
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
  // Read draft file object IDs without FOR UPDATE first to avoid AB-BA cycles
  // when two fenced cleanups inspect documents sharing the same storage object.
  const files = await sql<{ object_id: string }>`SELECT object_id FROM document_file
    WHERE document_id = ${id} ORDER BY id LIMIT 11`.execute(db);
  if (files.rows.length > 10) throw new Error('Draft file inventory exceeds approved bound');
  const objectIds = [...new Set(files.rows.map(({ object_id }) => object_id))].sort();
  const objectIdSet = new Set(objectIds);

  // Follow DOC-018 lock order in a single pass per table:
  // reservation (id) -> idempotency -> document_file (object_id, id) -> storage_object (id).
  const reservationRows =
    objectIds.length === 0
      ? await sql<{ object_id: string; matches_draft: number }>`
          SELECT object_id, 1 AS matches_draft FROM upload_reservation
          WHERE (owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId})
            OR document_id = ${id}
          ORDER BY id FOR UPDATE`.execute(db)
      : await sql<{ object_id: string; matches_draft: number }>`
          SELECT object_id,
            CASE WHEN (owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId})
              OR document_id = ${id} THEN 1 ELSE 0 END AS matches_draft
          FROM upload_reservation
          WHERE (owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId})
            OR document_id = ${id}
            OR object_id IN (${sql.join(objectIds)})
          ORDER BY id FOR UPDATE`.execute(db);
  const hasPendingReservation = reservationRows.rows.some((row) => row.matches_draft === 1);
  const pendingObjectIds = new Set<string>();
  for (const row of reservationRows.rows) {
    if (objectIdSet.has(row.object_id)) pendingObjectIds.add(row.object_id);
  }

  const replay = await sql`SELECT id FROM idempotency_record
    WHERE document_id = ${id} LIMIT 1 FOR UPDATE`.execute(db);

  const externalRefObjectIds = new Set<string>();
  const objectsById = new Map<
    string,
    { id: string; object_key: string; kind: ObjectKind; state: string; complete: number }
  >();
  if (objectIds.length > 0) {
    const fileRefRows = await sql<{ object_id: string; document_id: string }>`
      SELECT object_id, document_id FROM document_file
      WHERE object_id IN (${sql.join(objectIds)}) ORDER BY object_id, id FOR UPDATE`.execute(db);
    for (const row of fileRefRows.rows) {
      if (row.document_id !== id) externalRefObjectIds.add(row.object_id);
    }

    const verifiedFiles = await sql<{ object_id: string }>`SELECT object_id FROM document_file
      WHERE document_id = ${id} ORDER BY id LIMIT 11`.execute(db);
    if (verifiedFiles.rows.length > 10) {
      throw new Error('Draft file inventory exceeds approved bound');
    }
    for (const row of verifiedFiles.rows) {
      if (!objectIdSet.has(row.object_id)) {
        throw new Error('Draft file set changed during cleanup inspection');
      }
    }

    const objectRows = await sql<{
      id: string;
      object_key: string;
      kind: ObjectKind;
      state: string;
      complete: number;
    }>`SELECT id, object_key, kind, state,
        CASE WHEN verified_at IS NOT NULL AND delete_after IS NULL
          AND BINARY content_type = BINARY 'application/pdf'
          AND byte_size BETWEEN 5 AND ${Number.MAX_SAFE_INTEGER} AND OCTET_LENGTH(sha256) = 32
          THEN 1 ELSE 0 END AS complete
      FROM storage_object WHERE id IN (${sql.join(objectIds)}) ORDER BY id FOR UPDATE`.execute(db);
    for (const row of objectRows.rows) {
      verifyObjectIdentity({ id: row.id, key: row.object_key, kind: row.kind });
      objectsById.set(row.id, row);
    }
  }

  const shared: string[] = [];
  const exclusive: string[] = [];
  const unresolved: string[] = [];
  for (const objectId of objectIds) {
    const object = objectsById.get(objectId);
    if (!object) throw new Error('Missing draft storage object');
    if (
      object.kind !== 'ORIGINAL' ||
      object.state !== 'VERIFIED' ||
      object.complete !== 1 ||
      pendingObjectIds.has(objectId)
    ) {
      unresolved.push(objectId);
      continue;
    }
    (externalRefObjectIds.has(objectId) ? shared : exclusive).push(objectId);
  }
  return {
    kind: 'inspected',
    hasPendingReservation,
    hasReplayReference: replay.rows.length !== 0,
    shared,
    exclusive,
    unresolved,
  } as const;
}

// An exact reservation may exist without any draft (first upload). Inspect it
// under the fence, parent/reservation/object lock order, without changing state.
export async function inspectFencedUploadReservation(
  scope: AccountAuthorityScope,
  record: AccountDeletionIntent,
  target: { reservationId: string; documentId: string | null },
) {
  const intent = accountDeletionIntentSchema.parse(record);
  const reservationId = z.uuidv4().parse(target.reservationId);
  const documentId = z.uuidv4().nullable().parse(target.documentId);
  const { db } = scope;
  await requireFencedDocumentCleanup(scope, intent);
  if (documentId !== null) {
    const parent = await sql`SELECT id FROM document WHERE id = ${documentId}
      AND BINARY owner_id = BINARY ${intent.accountId}
      AND status = 'DRAFT' AND activated_at IS NULL FOR UPDATE`.execute(db);
    if (parent.rows.length !== 1) return { kind: 'unavailable' } as const;
  }
  const reservation = await sql<{ object_id: string; reserved_bytes: number; state: string }>`
    SELECT object_id, reserved_bytes, state FROM upload_reservation
    WHERE id = ${reservationId} AND BINARY owner_id = BINARY ${intent.accountId}
      AND document_id <=> ${documentId} FOR UPDATE`.execute(db);
  const attempt = reservation.rows[0];
  if (!attempt) return { kind: 'unavailable' } as const;
  // Lock referencing document_file rows strictly BEFORE storage_object (DOC-018).
  const reference = await sql`SELECT id FROM document_file WHERE object_id = ${attempt.object_id}
    ORDER BY id LIMIT 1 FOR UPDATE`.execute(db);
  const objects = await sql<{
    id: string;
    object_key: string;
    kind: ObjectKind;
    state: string;
    bytes: string | null;
    sha: string | null;
    content_type: string | null;
    verified: number;
    scheduled: number;
  }>`SELECT id, object_key, kind, state, CAST(byte_size AS CHAR) AS bytes,
      LOWER(HEX(sha256)) AS sha, content_type, verified_at IS NOT NULL AS verified,
      delete_after IS NOT NULL AS scheduled
    FROM storage_object WHERE id = ${attempt.object_id} FOR UPDATE`.execute(db);
  const object = objects.rows[0];
  if (!object) throw new Error('Missing reservation storage object');
  const identity = verifyObjectIdentity({
    id: object.id,
    key: object.object_key,
    kind: object.kind,
  });
  const clock = await sql<{ expired: number }>`SELECT expires_at <= UTC_TIMESTAMP(3) AS expired
    FROM upload_reservation WHERE id = ${reservationId}`.execute(db);
  if (!clock.rows[0]) throw new Error('Missing locked reservation');
  const expired = clock.rows[0].expired === 1;
  const hasFileReference = reference.rows.length !== 0;
  const base = {
    kind: 'inspected',
    reservationId,
    documentId,
    identity,
    expired,
    hasFileReference,
  } as const;
  // Expiry, a missing receipt or a successful readback never authorizes a delete.
  // A recorded pre-PUT receipt means the provider may still have accepted bytes.
  if (
    attempt.state !== 'RESERVED' ||
    object.kind !== 'ORIGINAL' ||
    object.state !== 'STAGED' ||
    object.verified !== 0 ||
    object.scheduled !== 0 ||
    hasFileReference
  ) {
    return { ...base, evidence: 'inconsistent' } as const;
  }
  if (object.bytes === null && object.sha === null && object.content_type === null) {
    return { ...base, evidence: 'receipt-not-recorded' } as const;
  }
  if (
    object.bytes === null ||
    object.sha === null ||
    object.content_type !== 'application/pdf' ||
    !/^[1-9][0-9]*$/.test(object.bytes)
  ) {
    return { ...base, evidence: 'inconsistent' } as const;
  }
  try {
    const receipt = verifyObjectReceipt(
      { byteLength: Number(object.bytes), sha256: object.sha },
      attempt.reserved_bytes,
    );
    if (receipt.byteLength < 5) return { ...base, evidence: 'inconsistent' } as const;
    return { ...base, evidence: 'provider-settlement-required', receipt } as const;
  } catch {
    return { ...base, evidence: 'inconsistent' } as const;
  }
}
