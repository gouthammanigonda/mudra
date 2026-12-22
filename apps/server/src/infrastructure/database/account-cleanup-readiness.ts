import { sql } from 'kysely';
import type { createUploadFingerprinter } from '../../domains/documents/upload-idempotency.js';
import {
  verifyObjectIdentity,
  verifyObjectReceipt,
  type ObjectKind,
} from '../../domains/documents/private-object.js';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import {
  accountDeletionIntentSchema,
  type AccountDeletionIntent,
} from '../recovery/recovery-ledger.js';
import { requireFencedDocumentCleanup } from './document-cleanup-inspection.js';
import { createUploadReplayCleanup } from './upload-replay-cleanup.js';

type ScopeDeriver = Pick<ReturnType<typeof createUploadFingerprinter>, 'scopeDigest'>;

/**
 * Tables in the approved schema that can hold object or account references but are
 * outside the 20-key development migration baseline. Any present table blocks readiness
 * until its owning domain registers a dedicated readiness participant.
 */
export const unmountedReferenceTableNames = [
  'recipient_grant',
  'recipient_session',
  'signing_mark',
  'finalization_attempt',
  'final_artifact',
  'custom_theme',
  'theme_preference',
] as const;

export type ReadinessParticipant = (
  scope: AccountAuthorityScope,
  intent: AccountDeletionIntent,
) => Promise<boolean>;

export type PendingReservationSummary = Readonly<{
  reservationId: string;
  documentId: string | null;
  objectId: string;
  expired: boolean;
  hasFileReference: boolean;
  evidence: 'receipt-not-recorded' | 'provider-settlement-required' | 'inconsistent';
}>;

export type AccountUploadCleanupReadiness = Readonly<{
  uploadBlockers: Readonly<{
    hasAttachedDocuments: boolean;
    hasPendingReservations: boolean;
    hasScopedReplayRecords: boolean;
    hasResidualDocumentReplayReferences: boolean;
  }>;
  objectInventory: Readonly<{
    sharedObjectIds: readonly string[];
    exclusiveObjectIds: readonly string[];
    deletingObjectIds: readonly string[];
    unresolvedObjectIds: readonly string[];
    pendingReservations: readonly PendingReservationSummary[];
  }>;
  unmountedReferenceTables: readonly string[];
  inventoryComplete: boolean;
  uploadReady: boolean;
}>;

/**
 * Fail-closed read-only aggregator compatible with PR #92's createIdentityCleanup
 * readiness callback. Requires at least one participant; never runs external I/O.
 */
export function composeCleanupReadiness(
  participants: readonly ReadinessParticipant[],
): ReadinessParticipant {
  if (participants.length === 0) {
    throw new Error('At least one cleanup readiness participant is required');
  }
  const checks = [...participants];
  return async (scope, record) => {
    const intent = accountDeletionIntentSchema.parse(record);
    for (const check of checks) {
      try {
        if ((await check(scope, intent)) !== true) return false;
      } catch {
        return false;
      }
    }
    return true;
  };
}

export function detectUnmountedReferenceTables(
  installedTables: readonly string[],
  coveredTables: readonly string[] = [],
): readonly string[] {
  const installed = new Set(installedTables);
  const covered = new Set(coveredTables);
  return unmountedReferenceTableNames.filter((name) => installed.has(name) && !covered.has(name));
}

/**
 * Read-only account-level upload and object cleanup inventory under the existing
 * account fence and approved lock order: fence -> document -> upload_reservation
 * -> idempotency_record -> document_file -> storage_object. Never mutates rows.
 */
export async function inspectAccountUploadCleanupReadiness(
  scope: AccountAuthorityScope,
  record: AccountDeletionIntent,
  retainedUploadKeys: readonly ScopeDeriver[],
  coveredExternalTables: readonly string[] = [],
): Promise<AccountUploadCleanupReadiness> {
  const intent = accountDeletionIntentSchema.parse(record);
  const { db } = scope;
  const { accountId } = intent;
  await requireFencedDocumentCleanup(scope, intent);

  const replayCleanup = createUploadReplayCleanup(retainedUploadKeys);
  const uploadBlockers = await replayCleanup.inspect(scope, intent);

  const tables = await sql<{ name: string }>`SELECT TABLE_NAME AS name
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`.execute(db);
  const unmountedReferenceTables = detectUnmountedReferenceTables(
    tables.rows.map((row) => row.name),
    coveredExternalTables,
  );

  // Lock still-attached documents in stable ID order (already locked by replay inspect).
  const ownedDocs = await sql<{ id: string }>`SELECT id FROM document
    WHERE owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId}
    ORDER BY id FOR UPDATE`.execute(db);
  const ownedDocIds = ownedDocs.rows.map((row) => row.id);
  const ownedDocSet = new Set(ownedDocIds);

  // Collect all reservations owned by the account or attached to its documents.
  const reservationRows =
    ownedDocIds.length === 0
      ? await sql<{
          id: string;
          document_id: string | null;
          object_id: string;
          reserved_bytes: number;
          state: string;
          expired: number;
        }>`SELECT id, document_id, object_id, reserved_bytes, state,
             expires_at <= UTC_TIMESTAMP(3) AS expired
           FROM upload_reservation
           WHERE owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId}
           ORDER BY id FOR UPDATE`.execute(db)
      : await sql<{
          id: string;
          document_id: string | null;
          object_id: string;
          reserved_bytes: number;
          state: string;
          expired: number;
        }>`SELECT id, document_id, object_id, reserved_bytes, state,
             expires_at <= UTC_TIMESTAMP(3) AS expired
           FROM upload_reservation
           WHERE (owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId})
             OR document_id IN (${sql.join(ownedDocIds)})
           ORDER BY id FOR UPDATE`.execute(db);

  const fileObjectIds = new Set<string>();
  if (ownedDocIds.length > 0) {
    const ownedFiles = await sql<{ object_id: string }>`SELECT object_id FROM document_file
      WHERE document_id IN (${sql.join(ownedDocIds)})
      ORDER BY id FOR UPDATE`.execute(db);
    for (const row of ownedFiles.rows) fileObjectIds.add(row.object_id);
  }

  const allObjectIds = [
    ...new Set([...fileObjectIds, ...reservationRows.rows.map((row) => row.object_id)]),
  ].sort();

  const objectById = new Map<
    string,
    {
      id: string;
      object_key: string;
      kind: ObjectKind;
      state: string;
      bytes: string | null;
      sha: string | null;
      content_type: string | null;
      verified: number;
      scheduled: number;
    }
  >();
  const sharedObjectIds: string[] = [];
  const exclusiveObjectIds: string[] = [];
  const deletingObjectIds: string[] = [];
  const unresolvedObjectIds: string[] = [];
  const reservedObjectIds = new Set(reservationRows.rows.map((row) => row.object_id));

  for (const objectId of allObjectIds) {
    const result = await sql<{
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
         LOWER(HEX(sha256)) AS sha, content_type,
         verified_at IS NOT NULL AS verified,
         delete_after IS NOT NULL AS scheduled
       FROM storage_object WHERE id = ${objectId} FOR UPDATE`.execute(db);
    const object = result.rows[0];
    if (!object) throw new Error('Missing referenced storage object');
    verifyObjectIdentity({ id: object.id, key: object.object_key, kind: object.kind });
    objectById.set(objectId, object);

    const fileRefs = await sql<{ document_id: string }>`SELECT document_id FROM document_file
      WHERE object_id = ${objectId} ORDER BY id FOR UPDATE`.execute(db);
    const hasExternalRef = fileRefs.rows.some((row) => !ownedDocSet.has(row.document_id));

    if (!fileObjectIds.has(objectId)) {
      // Reservation-only object classified below inside pendingReservations.
      continue;
    }
    if (object.state === 'DELETING') {
      deletingObjectIds.push(objectId);
      continue;
    }
    const validVerifiedReceipt = (() => {
      if (
        object.kind !== 'ORIGINAL' ||
        object.state !== 'VERIFIED' ||
        object.verified !== 1 ||
        object.scheduled !== 0 ||
        object.content_type !== 'application/pdf' ||
        object.bytes === null ||
        object.sha === null ||
        !/^[1-9][0-9]*$/.test(object.bytes)
      ) {
        return false;
      }
      try {
        const receipt = verifyObjectReceipt(
          { byteLength: Number(object.bytes), sha256: object.sha },
          Number.MAX_SAFE_INTEGER,
        );
        return receipt.byteLength >= 5;
      } catch {
        return false;
      }
    })();

    if (!validVerifiedReceipt || reservedObjectIds.has(objectId)) {
      unresolvedObjectIds.push(objectId);
      continue;
    }
    // shared = referenced outside the owner's attached docs; exclusive = attached docs only.
    if (hasExternalRef) {
      sharedObjectIds.push(objectId);
    } else {
      exclusiveObjectIds.push(objectId);
    }
  }

  const pendingReservations: PendingReservationSummary[] = [];
  for (const row of reservationRows.rows) {
    const object = objectById.get(row.object_id);
    if (!object) throw new Error('Missing reservation storage object');
    const anyFileRef = await sql`SELECT id FROM document_file
      WHERE object_id = ${row.object_id} LIMIT 1 FOR UPDATE`.execute(db);
    const hasFileReference = anyFileRef.rows.length !== 0;

    let evidence: PendingReservationSummary['evidence'] = 'inconsistent';
    if (
      row.state === 'RESERVED' &&
      object.kind === 'ORIGINAL' &&
      object.state === 'STAGED' &&
      object.verified === 0 &&
      object.scheduled === 0 &&
      !hasFileReference
    ) {
      if (object.bytes === null && object.sha === null && object.content_type === null) {
        evidence = 'receipt-not-recorded';
      } else if (
        object.bytes !== null &&
        object.sha !== null &&
        object.content_type === 'application/pdf' &&
        /^[1-9][0-9]*$/.test(object.bytes)
      ) {
        try {
          const receipt = verifyObjectReceipt(
            { byteLength: Number(object.bytes), sha256: object.sha },
            row.reserved_bytes,
          );
          if (receipt.byteLength >= 5) evidence = 'provider-settlement-required';
        } catch {
          evidence = 'inconsistent';
        }
      }
    }
    pendingReservations.push({
      reservationId: row.id,
      documentId: row.document_id,
      objectId: row.object_id,
      expired: row.expired === 1,
      hasFileReference,
      evidence,
    });
  }

  const inventoryComplete = unmountedReferenceTables.length === 0;
  const uploadReady =
    inventoryComplete &&
    !uploadBlockers.hasAttachedDocuments &&
    !uploadBlockers.hasPendingReservations &&
    !uploadBlockers.hasScopedReplayRecords &&
    !uploadBlockers.hasResidualDocumentReplayReferences &&
    sharedObjectIds.length === 0 &&
    exclusiveObjectIds.length === 0 &&
    deletingObjectIds.length === 0 &&
    unresolvedObjectIds.length === 0 &&
    pendingReservations.length === 0;

  return {
    uploadBlockers,
    objectInventory: {
      sharedObjectIds,
      exclusiveObjectIds,
      deletingObjectIds,
      unresolvedObjectIds,
      pendingReservations,
    },
    unmountedReferenceTables,
    inventoryComplete,
    uploadReady,
  };
}
