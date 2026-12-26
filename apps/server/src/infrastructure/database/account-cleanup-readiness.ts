import { sql } from 'kysely';
import { z } from 'zod';
import type { createUploadFingerprinter } from '../../domains/documents/upload-idempotency.js';
import {
  verifyObjectIdentity,
  verifyObjectReceipt,
  type ObjectKind,
} from '../../domains/documents/private-object.js';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import {
  accountDeletionIntentSchema,
  canonicalUuidV4Schema,
  type AccountDeletionIntent,
} from '../recovery/recovery-ledger.js';
import { draftCleanupTables } from './draft-account-cleanup.js';
import { requireFencedDocumentCleanup } from './document-cleanup-inspection.js';
import { inspectLockedUploadReplayReferences } from './upload-replay-cleanup.js';

type ScopeDeriver = Pick<ReturnType<typeof createUploadFingerprinter>, 'scopeDigest'>;

/**
 * Tables in the approved schema that can hold object or account references but are
 * outside the 20-key development migration baseline. Any present table blocks readiness
 * until its owning domain registers a dedicated readiness participant.
 */
export const unmountedReferenceTableNames = [
  ...draftCleanupTables,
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

export type CleanupObligationResult =
  | Readonly<{
      kind: 'verified';
      unresolvedObjectIds: readonly string[];
      unresolvedJobIds: readonly string[];
    }>
  | Readonly<{ kind: 'unavailable' }>;

/**
 * Independent durable evidence check for objects whose document/reservation rows were
 * already detached. Must be read-only and perform no external I/O inside locks.
 */
export type CleanupObligationCheck = (
  scope: AccountAuthorityScope,
  intent: AccountDeletionIntent,
) => Promise<CleanupObligationResult>;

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
  detachedObligations: Readonly<{
    status: 'verified' | 'unavailable';
    jobTablePresent: boolean;
    unresolvedObjectIds: readonly string[];
    unresolvedJobIds: readonly string[];
  }>;
  unmountedReferenceTables: readonly string[];
  attachedUploadClear: boolean;
  inventoryComplete: boolean;
  uploadReady: boolean;
}>;

export type AccountUploadReplayReadiness = AccountUploadCleanupReadiness &
  Readonly<{
    authorityState: 'fenced' | 'post-deletion-absent';
  }>;

export type AccountUploadReadinessOptions = Readonly<{
  coveredExternalTables?: readonly string[];
  cleanupObligations?: CleanupObligationCheck;
}>;

const uuidV4Schema = canonicalUuidV4Schema;
const obligationResultSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('verified'),
    unresolvedObjectIds: z.array(uuidV4Schema),
    unresolvedJobIds: z.array(uuidV4Schema),
  }),
  z.strictObject({ kind: z.literal('unavailable') }),
]);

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

function classifyReservationEvidence(
  reservation: { state: string; reserved_bytes: number },
  object: {
    kind: ObjectKind;
    state: string;
    bytes: string | null;
    sha: string | null;
    content_type: string | null;
    verified: number;
    scheduled: number;
  },
  hasFileReference: boolean,
): PendingReservationSummary['evidence'] {
  if (
    reservation.state !== 'RESERVED' ||
    object.kind !== 'ORIGINAL' ||
    object.state !== 'STAGED' ||
    object.verified !== 0 ||
    object.scheduled !== 0 ||
    hasFileReference
  ) {
    return 'inconsistent';
  }
  if (object.bytes === null && object.sha === null && object.content_type === null) {
    return 'receipt-not-recorded';
  }
  if (
    object.bytes !== null &&
    object.sha !== null &&
    object.content_type === 'application/pdf' &&
    /^[1-9][0-9]*$/.test(object.bytes)
  ) {
    try {
      const receipt = verifyObjectReceipt(
        { byteLength: Number(object.bytes), sha256: object.sha },
        reservation.reserved_bytes,
      );
      if (receipt.byteLength >= 5) return 'provider-settlement-required';
    } catch {
      return 'inconsistent';
    }
  }
  return 'inconsistent';
}

function isValidVerifiedOriginal(object: {
  kind: ObjectKind;
  state: string;
  bytes: string | null;
  sha: string | null;
  content_type: string | null;
  verified: number;
  scheduled: number;
}): boolean {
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
}

/**
 * Strict fenced check for account deletion replay callers.
 * Rejects any existing unfenced account or mismatched fence. Returns
 * 'post-deletion-absent' only when both `user` and `identity_delete_fence` are absent.
 */
async function requireAccountDeletionReplayAuthority(
  scope: AccountAuthorityScope,
  intent: AccountDeletionIntent,
): Promise<'fenced' | 'post-deletion-absent'> {
  const { db } = scope;
  const { accountId } = intent;
  const userRows = await sql<{ id: string }>`SELECT id FROM \`user\`
    WHERE id = ${accountId} AND BINARY id = BINARY ${accountId}
    FOR UPDATE`.execute(db);
  const fenceRows = await sql<{ intent_id: string; prepared_at: string }>`SELECT intent_id,
    CONCAT(LEFT(DATE_FORMAT(prepared_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS prepared_at
    FROM identity_delete_fence
    WHERE user_id = ${accountId} AND BINARY user_id = BINARY ${accountId}
    FOR UPDATE`.execute(db);
  const hasUser = userRows.rows.length === 1;
  const fence = fenceRows.rows[0];
  if (
    (hasUser && !fence) ||
    (fence && (fence.intent_id !== intent.intentId || fence.prepared_at !== intent.preparedAt))
  ) {
    throw new Error('Matching account deletion fence required');
  }
  return fence ? 'fenced' : 'post-deletion-absent';
}

/**
 * Read-only account-level upload and object cleanup inventory under the existing
 * account fence and DOC-018 lock order: fence -> document -> upload_reservation ->
 * idempotency_record -> document_file (all refs ordered by id) -> storage_object
 * (ordered by id) -> job (ordered by id). Never mutates rows or does external I/O.
 * Fails closed when the job table or independent detached-obligation check is absent.
 */
export async function inspectAccountUploadCleanupReadiness(
  scope: AccountAuthorityScope,
  record: AccountDeletionIntent,
  retainedUploadKeys: readonly ScopeDeriver[],
  options: AccountUploadReadinessOptions = {},
): Promise<AccountUploadCleanupReadiness> {
  const intent = accountDeletionIntentSchema.parse(record);
  await requireFencedDocumentCleanup(scope, intent);
  return inspectAccountUploadInventory(scope, intent, retainedUploadKeys, options);
}

/**
 * Replay-safe companion to `inspectAccountUploadCleanupReadiness` for `createIdentityCleanup`.
 * Caller MUST verify independent durable intent authority outside all database locks first.
 * Preserves strict fence checks for existing accounts; when both `user` and
 * `identity_delete_fence` are absent, still verifies retained replay keys, residual
 * references, unmounted tables, durable job rows and independent obligations.
 */
export async function inspectAccountUploadReplayReadiness(
  scope: AccountAuthorityScope,
  record: AccountDeletionIntent,
  retainedUploadKeys: readonly ScopeDeriver[],
  options: AccountUploadReadinessOptions = {},
): Promise<AccountUploadReplayReadiness> {
  const intent = accountDeletionIntentSchema.parse(record);
  if (retainedUploadKeys.length === 0) {
    throw new Error('Upload replay scope inventory unavailable');
  }
  const authorityState = await requireAccountDeletionReplayAuthority(scope, intent);
  const readiness = await inspectAccountUploadInventory(scope, intent, retainedUploadKeys, options);
  return { ...readiness, authorityState };
}

async function inspectAccountUploadInventory(
  scope: AccountAuthorityScope,
  intent: AccountDeletionIntent,
  retainedUploadKeys: readonly ScopeDeriver[],
  options: AccountUploadReadinessOptions,
): Promise<AccountUploadCleanupReadiness> {
  const { db } = scope;
  const { accountId } = intent;
  if (retainedUploadKeys.length === 0) {
    throw new Error('Upload replay scope inventory unavailable');
  }

  const tables = await sql<{ name: string }>`SELECT TABLE_NAME AS name
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`.execute(db);
  const tableNames = tables.rows.map((row) => row.name);
  const jobTablePresent = tableNames.includes('job');
  const unmountedReferenceTables = detectUnmountedReferenceTables(
    tableNames,
    options.coveredExternalTables ?? [],
  );

  // Strict DOC-018 single-pass order: document (id) -> upload_reservation (id) -> idempotency_record.
  const ownedDocs = await sql<{ id: string }>`SELECT id FROM document
    WHERE owner_id = ${accountId} AND BINARY owner_id = BINARY ${accountId}
    ORDER BY id FOR UPDATE`.execute(db);
  const ownedDocIds = ownedDocs.rows.map((row) => row.id);
  const ownedDocSet = new Set(ownedDocIds);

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

  const replayBlockers = await inspectLockedUploadReplayReferences(
    scope,
    accountId,
    ownedDocIds,
    retainedUploadKeys,
  );
  const uploadBlockers = {
    hasAttachedDocuments: ownedDocIds.length !== 0,
    hasPendingReservations: reservationRows.rows.length !== 0,
    hasScopedReplayRecords: replayBlockers.hasScopedReplayRecords,
    hasResidualDocumentReplayReferences: replayBlockers.hasResidualDocumentReplayReferences,
  } as const;

  // Read owned document_file object IDs without FOR UPDATE first so we never hold
  // an owned subset before acquiring the global (object_id, id) document_file locks.
  // Owned document rows are already locked and fenced, preventing owned inserts/deletes.
  const initialOwnedObjectIds = new Set<string>();
  if (ownedDocIds.length > 0) {
    const ownedFiles = await sql<{ object_id: string }>`SELECT object_id FROM document_file
      WHERE document_id IN (${sql.join(ownedDocIds)})
      ORDER BY id`.execute(db);
    for (const row of ownedFiles.rows) initialOwnedObjectIds.add(row.object_id);
  }

  const allObjectIds = [
    ...new Set([...initialOwnedObjectIds, ...reservationRows.rows.map((row) => row.object_id)]),
  ].sort();

  // Single globally ordered pass prevents AB-BA cycles between two fenced cleanups
  // sharing an object, and completes strictly BEFORE any storage_object lock.
  const fileRefsByObject = new Map<string, string[]>();
  const fileObjectIds = new Set<string>();
  if (allObjectIds.length > 0) {
    const allFileRefs = await sql<{
      object_id: string;
      document_id: string;
    }>`SELECT object_id, document_id FROM document_file
      WHERE object_id IN (${sql.join(allObjectIds)})
      ORDER BY object_id, id FOR UPDATE`.execute(db);
    for (const ref of allFileRefs.rows) {
      const list = fileRefsByObject.get(ref.object_id) ?? [];
      list.push(ref.document_id);
      fileRefsByObject.set(ref.object_id, list);
      if (ownedDocSet.has(ref.document_id)) fileObjectIds.add(ref.object_id);
    }
  }
  if (ownedDocIds.length > 0) {
    const verifiedOwned = await sql<{ object_id: string }>`SELECT object_id FROM document_file
      WHERE document_id IN (${sql.join(ownedDocIds)})
      ORDER BY id`.execute(db);
    for (const row of verifiedOwned.rows) {
      if (!allObjectIds.includes(row.object_id)) {
        throw new Error('Owned document file set changed during cleanup inspection');
      }
      fileObjectIds.add(row.object_id);
    }
  }

  // Acquire all storage_object locks strictly AFTER all document_file locks.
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
  if (allObjectIds.length > 0) {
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
         LOWER(HEX(sha256)) AS sha, content_type,
         verified_at IS NOT NULL AS verified,
         delete_after IS NOT NULL AS scheduled
       FROM storage_object
       WHERE id IN (${sql.join(allObjectIds)})
       ORDER BY id FOR UPDATE`.execute(db);
    for (const object of objects.rows) {
      verifyObjectIdentity({ id: object.id, key: object.object_key, kind: object.kind });
      objectById.set(object.id, object);
    }
  }

  const sharedObjectIds: string[] = [];
  const exclusiveObjectIds: string[] = [];
  const deletingObjectIds: string[] = [];
  const unresolvedObjectIds: string[] = [];
  const reservedObjectIds = new Set(reservationRows.rows.map((row) => row.object_id));

  for (const objectId of allObjectIds) {
    const object = objectById.get(objectId);
    if (!object) throw new Error('Missing referenced storage object');
    if (!fileObjectIds.has(objectId)) continue;
    if (object.state === 'DELETING') {
      deletingObjectIds.push(objectId);
      continue;
    }
    if (!isValidVerifiedOriginal(object) || reservedObjectIds.has(objectId)) {
      unresolvedObjectIds.push(objectId);
      continue;
    }
    const refs = fileRefsByObject.get(objectId) ?? [];
    const hasExternalRef = refs.some((docId) => !ownedDocSet.has(docId));
    // shared = referenced outside the owner's attached docs; exclusive = attached docs only.
    if (hasExternalRef) {
      sharedObjectIds.push(objectId);
    } else {
      exclusiveObjectIds.push(objectId);
    }
  }

  const pendingReservations: PendingReservationSummary[] = reservationRows.rows.map((row) => {
    const object = objectById.get(row.object_id);
    if (!object) throw new Error('Missing reservation storage object');
    const hasFileReference = (fileRefsByObject.get(row.object_id)?.length ?? 0) > 0;
    return {
      reservationId: row.id,
      documentId: row.document_id,
      objectId: row.object_id,
      expired: row.expired === 1,
      hasFileReference,
      evidence: classifyReservationEvidence(row, object, hasFileReference),
    };
  });

  // Discover detached cleanup obligations from durable job rows (after object locks).
  const unresolvedJobIds = new Set<string>();
  const unresolvedObligationObjects = new Set<string>();
  let malformedJobPayload = false;
  if (jobTablePresent) {
    // DB-04/DB-05: query indexed STORED ascii_bin intent_id without BINARY cast.
    const jobRows = await sql<{
      id: string;
      state: string;
      object_id: string | null;
      object_id_type: string | null;
    }>`SELECT id, state,
        JSON_UNQUOTE(JSON_EXTRACT(payload, '$.objectId')) AS object_id,
        JSON_TYPE(JSON_EXTRACT(payload, '$.objectId')) AS object_id_type
      FROM job
      WHERE type = 'ORIGINAL_SETTLEMENT'
        AND intent_id = ${intent.intentId}
      ORDER BY id FOR UPDATE`.execute(db);
    for (const row of jobRows.rows) {
      const validObjectId =
        row.object_id_type === 'STRING' &&
        typeof row.object_id === 'string' &&
        uuidV4Schema.safeParse(row.object_id).success;
      // Fail closed on malformed payload even when state = 'SUCCEEDED'.
      if (!validObjectId) {
        malformedJobPayload = true;
        unresolvedJobIds.add(row.id);
        continue;
      }
      if (row.state !== 'SUCCEEDED') {
        unresolvedJobIds.add(row.id);
        unresolvedObligationObjects.add(row.object_id!);
      }
    }
  }

  let obligationsStatus: 'verified' | 'unavailable' = 'unavailable';
  if (jobTablePresent && !malformedJobPayload && options.cleanupObligations) {
    try {
      const checked = obligationResultSchema.parse(await options.cleanupObligations(scope, intent));
      if (checked.kind === 'verified') {
        obligationsStatus = 'verified';
        for (const id of checked.unresolvedJobIds) unresolvedJobIds.add(id);
        for (const id of checked.unresolvedObjectIds) unresolvedObligationObjects.add(id);
      }
    } catch {
      obligationsStatus = 'unavailable';
    }
  }

  const attachedUploadClear =
    !uploadBlockers.hasAttachedDocuments &&
    !uploadBlockers.hasPendingReservations &&
    !uploadBlockers.hasScopedReplayRecords &&
    !uploadBlockers.hasResidualDocumentReplayReferences &&
    sharedObjectIds.length === 0 &&
    exclusiveObjectIds.length === 0 &&
    deletingObjectIds.length === 0 &&
    unresolvedObjectIds.length === 0 &&
    pendingReservations.length === 0;

  const inventoryComplete =
    unmountedReferenceTables.length === 0 && obligationsStatus === 'verified';
  const uploadReady =
    inventoryComplete &&
    attachedUploadClear &&
    unresolvedJobIds.size === 0 &&
    unresolvedObligationObjects.size === 0;

  return {
    uploadBlockers,
    objectInventory: {
      sharedObjectIds,
      exclusiveObjectIds,
      deletingObjectIds,
      unresolvedObjectIds,
      pendingReservations,
    },
    detachedObligations: {
      status: obligationsStatus,
      jobTablePresent,
      unresolvedObjectIds: [...unresolvedObligationObjects].sort(),
      unresolvedJobIds: [...unresolvedJobIds].sort(),
    },
    unmountedReferenceTables,
    attachedUploadClear,
    inventoryComplete,
    uploadReady,
  };
}
