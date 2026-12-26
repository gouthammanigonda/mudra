import { sql } from 'kysely';
import type { Pool } from 'mysql2';
import {
  classifyFileOrder,
  fileOrderCommandSchema,
  type FileOrderCommand,
} from '../../domains/documents/file-order.js';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import {
  readLockedSessionClock,
  type SessionIdentity,
} from '../../domains/identity/session-activity.js';
import { maximumRevision } from '../../domains/runtime-config/limits.js';
import { advanceDraftRetention } from '../../domains/runtime-config/retention-policy.js';
import { withRetryableAccountAuthority } from './transaction-retry.js';

export type OrderOutcome =
  | { kind: 'ordered'; revision: string; updatedAt: string; fileIds: readonly string[] }
  | { kind: 'revision-conflict'; currentRevision: string }
  | { kind: 'denied' | 'invalid-state' | 'invalid-order' };

function mysqlTime(instant: string) {
  return instant.slice(0, -1).replace('T', ' ');
}

// Internal transaction participant. Call only with the exact session's account authority.
// The account lock precedes the document lock, shared with upload and removal.
export async function writeFileOrder(
  scope: AccountAuthorityScope,
  session: SessionIdentity,
  input: FileOrderCommand,
): Promise<OrderOutcome> {
  const parsed = fileOrderCommandSchema.safeParse(input);
  if (!parsed.success) return { kind: 'invalid-order' };
  const { documentId, expectedRevision, fileIds } = parsed.data;
  const { db, connection } = scope;
  const verified = await sql`SELECT id FROM \`user\` WHERE id = ${session.userId}
    AND BINARY id = BINARY ${session.userId} AND emailVerified = 1 FOR UPDATE`.execute(db);
  if (verified.rows.length !== 1) return { kind: 'denied' };

  const locked = await sql<{
    revision: string;
    status: string;
    editable: number;
    configRevision: string | null;
    days: number | null;
    purgeAt: string | null;
    updatedAt: string;
  }>`SELECT CAST(revision AS CHAR) AS revision, status,
      (activated_at IS NULL AND purge_started_at IS NULL) AS editable,
      CAST(retention_config_revision AS CHAR) AS configRevision, retention_days AS days,
      CONCAT(LEFT(DATE_FORMAT(purge_at, '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS purgeAt,
      CONCAT(LEFT(DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS updatedAt
    FROM document WHERE id = ${documentId}
      AND BINARY owner_id = BINARY ${session.userId} FOR UPDATE`.execute(db);
  const document = locked.rows[0];
  if (!document) return { kind: 'denied' };
  if (
    document.status !== 'DRAFT' ||
    document.editable !== 1 ||
    document.configRevision === null ||
    document.days === null ||
    document.purgeAt === null
  ) {
    return { kind: 'invalid-state' };
  }

  const files = await sql<{ id: string; position: number }>`SELECT id, position
    FROM document_file WHERE document_id = ${documentId} ORDER BY position FOR UPDATE`.execute(db);
  if (files.rows.length > 10 || files.rows.some((file, index) => file.position !== index)) {
    throw new Error('Document positions require reconciliation');
  }

  // Recheck session and purge deadline after waiting for all relevant row locks.
  if (!(await readLockedSessionClock(connection, session))) return { kind: 'denied' };
  const clock = await sql<{ now: string }>`SELECT
    CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS now
    FROM document WHERE id = ${documentId} AND purge_started_at IS NULL
      AND purge_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
  const now = clock.rows[0]?.now;
  if (!now) return { kind: 'invalid-state' };
  if (document.revision !== expectedRevision) {
    return { kind: 'revision-conflict', currentRevision: document.revision };
  }

  const current = files.rows.map((file) => file.id);
  const change = classifyFileOrder(current, fileIds);
  if (change === 'invalid') return { kind: 'invalid-order' };
  if (change === 'unchanged') {
    return {
      kind: 'ordered',
      revision: document.revision,
      updatedAt: document.updatedAt,
      fileIds,
    };
  }
  if (document.revision === maximumRevision) throw new Error('Document revision exhausted');

  const pin = advanceDraftRetention(
    { configRevision: document.configRevision, days: document.days, purgeAt: document.purgeAt },
    now,
  );
  const revision = (BigInt(document.revision) + 1n).toString();
  // Existing positions are 0–9; a disjoint temporary range avoids unique-key swaps.
  const staged = await sql`UPDATE document_file SET position = position + 10
    WHERE document_id = ${documentId}`.execute(db);
  if (staged.numAffectedRows !== BigInt(fileIds.length)) {
    throw new Error('File order unavailable');
  }
  for (const [position, id] of fileIds.entries()) {
    const updated = await sql`UPDATE document_file SET position = ${position}
      WHERE document_id = ${documentId} AND id = ${id}`.execute(db);
    if (updated.numAffectedRows !== 1n) throw new Error('File position unavailable');
  }
  // Only positions and meaningful draft metadata change; page and object IDs stay untouched.
  const time = mysqlTime(now);
  const updated = await sql`UPDATE document SET revision = ${revision},
    last_meaningful_at = ${time}, updated_at = ${time}, purge_at = ${mysqlTime(pin.purgeAt)}
    WHERE id = ${documentId} AND revision = CAST(${document.revision} AS UNSIGNED)
      AND purge_started_at IS NULL AND purge_at > UTC_TIMESTAMP(3)`.execute(db);
  if (updated.numAffectedRows !== 1n || !(await readLockedSessionClock(connection, session))) {
    throw new Error('Document revision unavailable');
  }
  return { kind: 'ordered', revision, updatedAt: now, fileIds };
}

export async function reorderDocumentFiles(
  pool: Pool,
  session: SessionIdentity,
  input: FileOrderCommand,
): Promise<OrderOutcome> {
  const parsed = fileOrderCommandSchema.safeParse(input);
  if (!parsed.success) return { kind: 'invalid-order' };
  const result = await withRetryableAccountAuthority(
    pool,
    { userId: session.userId, session, isolationLevel: 'READ COMMITTED' },
    (scope) => writeFileOrder(scope, session, parsed.data),
  );
  return result.kind === 'denied' ? { kind: 'denied' } : result.value;
}
