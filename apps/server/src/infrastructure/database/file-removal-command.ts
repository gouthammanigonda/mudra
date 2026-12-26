import { sql } from 'kysely';
import type { Pool } from 'mysql2';
import {
  fileRemovalInput,
  planFileRemoval,
  type FileRemovalCommand,
} from '../../domains/documents/file-removal.js';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import {
  readLockedSessionClock,
  type SessionIdentity,
} from '../../domains/identity/session-activity.js';
import { maximumRevision } from '../../domains/runtime-config/limits.js';
import {
  advanceDraftRetention,
  assertEffectivePolicyV2,
} from '../../domains/runtime-config/retention-policy.js';
import { readActiveV2 } from './runtime-config-repository.js';
import { withRetryableAccountAuthority } from './transaction-retry.js';
import { readUsage } from './upload-reservation-service.js';

export type RemovalOutcome =
  | {
      kind: 'written';
      revision: string;
      updatedAt: string;
      objectDisposition: 'scheduled-unreferenced' | 'retained-referenced';
    }
  | { kind: 'revision-conflict'; currentRevision: string }
  | { kind: 'denied' | 'invalid-request' | 'invalid-state' | 'dependency-unavailable' };

// Later tables can own additional storage references. Fail closed until integrated.
const unintegratedTables = ['signing_mark', 'final_artifact', 'finalization_attempt'] as const;

const mysqlTime = (instant: string) => instant.slice(0, -1).replace('T', ' ');

// Internal transaction participant. Caller must hold exact account authority.
// Lock order matches DOC-018: user -> document -> document_file -> document_page
// -> referencing document_file/upload_reservation -> storage_object.
export async function writeFileRemoval(
  { db, connection }: AccountAuthorityScope,
  session: SessionIdentity,
  input: FileRemovalCommand,
): Promise<RemovalOutcome> {
  const parsed = fileRemovalInput.safeParse(input);
  if (!parsed.success) return { kind: 'invalid-request' };
  const { documentId, fileId, expectedRevision } = parsed.data;

  // Unintegrated storage references still prevent mutation.
  const externalTables = await sql<{ name: string }>`SELECT TABLE_NAME AS name
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME IN (${sql.join(unintegratedTables)})`.execute(db);
  if (externalTables.rows.length > 0) return { kind: 'dependency-unavailable' };
  const draftTables = await sql`SELECT TABLE_NAME FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
      AND TABLE_NAME IN ('recipient', 'field', 'radio_group')`.execute(db);
  if (draftTables.rows.length !== 0 && draftTables.rows.length !== 3)
    return { kind: 'dependency-unavailable' };

  const verified = await sql`SELECT id FROM \`user\` WHERE id = ${session.userId}
    AND BINARY id = BINARY ${session.userId} AND emailVerified = 1 FOR UPDATE`.execute(db);
  if (verified.rows.length !== 1) return { kind: 'denied' };

  const live = await readActiveV2(db, 'admission');
  assertEffectivePolicyV2(live.limits);

  const locked = await sql<{
    revision: string;
    eligible: number;
    config_revision: string | null;
    days: number | null;
    purge_at: string | null;
  }>`SELECT CAST(revision AS CHAR) AS revision,
      (status = 'DRAFT' AND activated_at IS NULL AND purge_started_at IS NULL
        AND purge_at > UTC_TIMESTAMP(3)) AS eligible,
      CAST(retention_config_revision AS CHAR) AS config_revision,
      retention_days AS days,
      CONCAT(LEFT(DATE_FORMAT(purge_at, '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS purge_at
    FROM document WHERE id = ${documentId}
      AND BINARY owner_id = BINARY ${session.userId} FOR UPDATE`.execute(db);
  const draft = locked.rows[0];
  if (!draft) return { kind: 'denied' };
  if (draft.eligible !== 1 || !draft.config_revision || draft.days === null || !draft.purge_at) {
    return { kind: 'invalid-state' };
  }

  const files = await sql<{
    id: string;
    position: number;
    object_id: string;
    page_count: number;
  }>`SELECT id, position, object_id, page_count FROM document_file
    WHERE document_id = ${documentId} ORDER BY position FOR UPDATE`.execute(db);
  const plan = planFileRemoval(files.rows, fileId);
  if (!plan) return { kind: 'denied' };

  // Recheck session and purge deadline before returning conflict metadata.
  if (!(await readLockedSessionClock(connection, session))) return { kind: 'denied' };
  const clock = await sql<{ now: string }>`SELECT
    CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS now
    FROM document WHERE id = ${documentId} AND purge_started_at IS NULL
      AND purge_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
  const now = clock.rows[0]?.now;
  if (!now) return { kind: 'invalid-state' };
  if (draft.revision !== expectedRevision) {
    return { kind: 'revision-conflict', currentRevision: draft.revision };
  }
  // Drafts must keep at least one accepted PDF until empty-draft lifecycle is approved;
  // owners delete the whole draft via DELETE /api/v1/documents/:id.
  if (files.rows.length === 1) return { kind: 'invalid-state' };
  if (draft.revision === maximumRevision) throw new Error('Document revision exhausted');

  const file = files.rows.find((row) => row.id === fileId)!;
  const pages = await sql<{ id: string; source_page_index: number }>`
    SELECT id, source_page_index FROM document_page WHERE document_id = ${documentId}
      AND file_id = ${fileId} ORDER BY source_page_index FOR UPDATE`.execute(db);
  if (
    pages.rows.length !== file.page_count ||
    pages.rows.some((page, index) => page.source_page_index !== index)
  ) {
    throw new Error('Document pages require reconciliation');
  }

  // Lock every other reference to the storage object strictly BEFORE locking storage_object.
  const otherFileRefs = await sql<{ id: string }>`SELECT id FROM document_file
    WHERE object_id = ${file.object_id} AND id <> ${fileId}
    ORDER BY id FOR UPDATE`.execute(db);
  const reservationRefs = await sql<{ id: string }>`SELECT id FROM upload_reservation
    WHERE object_id = ${file.object_id}
    ORDER BY id FOR UPDATE`.execute(db);
  const object = await sql<{ bytes: string }>`
    SELECT CAST(byte_size AS CHAR) AS bytes FROM storage_object
    WHERE id = ${file.object_id} AND kind = 'ORIGINAL' AND state = 'VERIFIED'
      AND byte_size > 0 AND sha256 IS NOT NULL FOR UPDATE`.execute(db);
  const bytes = Number(object.rows[0]?.bytes);
  if (!Number.isSafeInteger(bytes) || bytes < 1) {
    throw new Error('Document object requires reconciliation');
  }

  // Re-sample time only after all locks are held; confirm session still valid.
  if (!(await readLockedSessionClock(connection, session))) return { kind: 'denied' };
  const finalClock = await sql<{ now: string }>`SELECT
    CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS now
    FROM document WHERE id = ${documentId} AND purge_started_at IS NULL
      AND purge_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
  const effectiveNow = finalClock.rows[0]?.now;
  if (!effectiveNow) return { kind: 'invalid-state' };
  const time = mysqlTime(effectiveNow);
  const before = await readUsage(db, documentId, session.userId, time);
  const pin = advanceDraftRetention(
    { configRevision: draft.config_revision, days: draft.days, purgeAt: draft.purge_at },
    effectiveNow,
  );

  if (draftTables.rows.length === 3) {
    // A radio group can remain incomplete in a draft; only fields on these pages are removed.
    await sql`DELETE f FROM field f JOIN document_page p
      ON p.document_id=f.document_id AND p.id=f.page_id
      WHERE f.document_id=${documentId} AND p.file_id=${fileId}`.execute(db);
  }
  const removedPages = await sql`DELETE FROM document_page
    WHERE document_id = ${documentId} AND file_id = ${fileId}`.execute(db);
  if (removedPages.numAffectedRows !== BigInt(file.page_count)) {
    throw new Error('Page removal unavailable');
  }
  const removedFile = await sql`DELETE FROM document_file
    WHERE document_id = ${documentId} AND id = ${fileId}`.execute(db);
  if (removedFile.numAffectedRows !== 1n) throw new Error('File removal unavailable');

  for (const shift of plan.shifts) {
    const moved = await sql`UPDATE document_file SET position = ${shift.to}
      WHERE document_id = ${documentId} AND id = ${shift.id}
        AND position = ${shift.from}`.execute(db);
    if (moved.numAffectedRows !== 1n) throw new Error('File position unavailable');
  }

  const after = await readUsage(db, documentId, session.userId, time);
  if (
    after.acceptedFiles !== before.acceptedFiles - 1 ||
    after.acceptedPages !== before.acceptedPages - file.page_count ||
    after.acceptedBytes !== before.acceptedBytes - bytes ||
    after.reservedFiles !== before.reservedFiles ||
    after.reservedBytes !== before.reservedBytes
  ) {
    throw new Error('Document quota requires reconciliation');
  }

  // Keep state = 'VERIFIED' and never perform physical storage I/O inside DB locks.
  // Mark delete_after only when zero file/reservation references remain so duplicate
  // uploads cannot reuse the object while settlement owns DELETING + physical removal.
  const hasRemainingReference = otherFileRefs.rows.length > 0 || reservationRefs.rows.length > 0;
  let objectDisposition: 'scheduled-unreferenced' | 'retained-referenced' = 'retained-referenced';
  if (!hasRemainingReference) {
    const scheduled = await sql`UPDATE storage_object
      SET delete_after = COALESCE(delete_after, ${time})
      WHERE id = ${file.object_id} AND kind = 'ORIGINAL' AND state = 'VERIFIED'`.execute(db);
    if (scheduled.numAffectedRows !== 1n) {
      throw new Error('Document object cleanup scheduling unavailable');
    }
    objectDisposition = 'scheduled-unreferenced';
  }

  // Retain upload replay records so idempotent retry stays safe and fenced.
  const revision = (BigInt(draft.revision) + 1n).toString();
  const updated = await sql`UPDATE document SET revision = ${revision},
    last_meaningful_at = ${time}, updated_at = ${time}, purge_at = ${mysqlTime(pin.purgeAt)}
    WHERE id = ${documentId} AND revision = CAST(${draft.revision} AS UNSIGNED)
      AND purge_started_at IS NULL AND purge_at > UTC_TIMESTAMP(3)`.execute(db);
  if (updated.numAffectedRows !== 1n || !(await readLockedSessionClock(connection, session))) {
    throw new Error('Document revision unavailable');
  }
  return { kind: 'written', revision, updatedAt: effectiveNow, objectDisposition };
}

export async function removeDocumentFile(
  pool: Pool,
  session: SessionIdentity,
  input: FileRemovalCommand,
): Promise<RemovalOutcome> {
  const parsed = fileRemovalInput.safeParse(input);
  if (!parsed.success) return { kind: 'invalid-request' };
  const result = await withRetryableAccountAuthority(
    pool,
    { userId: session.userId, session, isolationLevel: 'READ COMMITTED' },
    (scope) => writeFileRemoval(scope, session, parsed.data),
  );
  return result.kind === 'denied' ? { kind: 'denied' } : result.value;
}
