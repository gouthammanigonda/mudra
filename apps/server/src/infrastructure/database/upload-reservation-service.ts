import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { Pool } from 'mysql2';
import {
  newObjectIdentity,
  verifyObjectIdentity,
  verifyObjectReceipt,
  type ObjectIdentity,
  type PrivateObjectReceipt,
} from '../../domains/documents/private-object.js';
import { checkUploadReservation, type UploadUsage } from '../../domains/documents/upload-quota.js';
import { withRetryableAccountAuthority } from './transaction-retry.js';
import {
  readLockedSessionClock,
  type SessionIdentity,
} from '../../domains/identity/session-activity.js';
import {
  limitsSchemaVersion,
  maximumRevision,
  type Snapshot,
} from '../../domains/runtime-config/limits.js';
import {
  assertEffectivePolicyV2,
  projectQuotaLimits,
} from '../../domains/runtime-config/retention-policy.js';
import { readActiveV2, type RuntimeConfigDb } from './runtime-config-repository.js';

export type Target =
  | Readonly<{ kind: 'first' }>
  | Readonly<{ kind: 'additional'; documentId: string; expectedRevision: string }>;

type ReservationOutcome =
  | Readonly<{
      kind: 'reserved';
      reservationId: string;
      identity: ObjectIdentity;
      snapshot: Snapshot;
      reservedBytes: number;
    }>
  | Readonly<{ kind: 'revision-conflict'; currentRevision: string }>
  | Readonly<{ kind: 'quota-exceeded'; violations: readonly string[] }>
  | Readonly<{ kind: 'denied' | 'invalid-state' | 'unavailable' }>;

function unsigned(value: string): number {
  if (!/^(0|[1-9][0-9]*)$/.test(value)) throw new Error('Invalid upload aggregate');
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error('Upload aggregate exceeds safe range');
  return number;
}

// Caller holds the parent document lock. All writers of its quota-bearing rows
// must participate in the same lock protocol.
export async function readUsage(
  db: RuntimeConfigDb,
  documentId: string,
  userId: string,
  now: string,
  excludeReservationId?: string,
) {
  const accepted = await sql<{
    bytes: string;
    files: string;
    pages: string;
    invalid: string;
  }>`SELECT CAST(COALESCE(SUM(o.byte_size),0) AS CHAR) AS bytes,
      CAST(COUNT(*) AS CHAR) AS files,
      CAST(COALESCE(SUM(f.page_count),0) AS CHAR) AS pages,
      CAST(COALESCE(SUM(CASE WHEN o.kind <> 'ORIGINAL' OR o.state <> 'VERIFIED'
        OR o.byte_size IS NULL OR o.byte_size = 0 OR o.sha256 IS NULL
        THEN 1 ELSE 0 END),0) AS CHAR) AS invalid
    FROM document_file f JOIN storage_object o ON o.id = f.object_id
    WHERE f.document_id = ${documentId}`.execute(db);
  const pending = await sql<{ bytes: string; files: string; invalid: string }>`SELECT
      CAST(COALESCE(SUM(reserved_bytes),0) AS CHAR) AS bytes,
      CAST(COUNT(*) AS CHAR) AS files,
      CAST(COALESCE(SUM(CASE WHEN BINARY owner_id <> BINARY ${userId}
        OR state <> 'RESERVED' THEN 1 ELSE 0 END),0) AS CHAR) AS invalid
    FROM upload_reservation WHERE document_id = ${documentId}
      AND expires_at > CAST(${now} AS DATETIME(3))
      AND (${excludeReservationId ?? null} IS NULL OR id <> ${excludeReservationId ?? null})`.execute(
    db,
  );
  const a = accepted.rows[0];
  const p = pending.rows[0];
  if (!a || !p || unsigned(a.invalid) !== 0 || unsigned(p.invalid) !== 0) {
    throw new Error('Upload quota state requires reconciliation');
  }
  return {
    acceptedBytes: unsigned(a.bytes),
    acceptedFiles: unsigned(a.files),
    acceptedPages: unsigned(a.pages),
    reservedBytes: unsigned(p.bytes),
    reservedFiles: unsigned(p.files),
  };
}

export const emptyUsage: UploadUsage = Object.freeze({
  acceptedBytes: 0,
  acceptedFiles: 0,
  acceptedPages: 0,
  reservedBytes: 0,
  reservedFiles: 0,
});

// Internal service, not an HTTP endpoint. The authenticated session and lease
// bound come from trusted application composition, never a browser lease value.
// No network I/O, retry or document publication occurs in this transaction.
export async function reserveUpload(
  pool: Pool,
  session: SessionIdentity,
  target: Target,
  requestedBytes: number,
  leaseMs: number,
): Promise<ReservationOutcome> {
  if (
    !Number.isSafeInteger(requestedBytes) ||
    requestedBytes < 1 ||
    !Number.isSafeInteger(leaseMs) ||
    leaseMs < 1 ||
    leaseMs > 2_147_483_647
  ) {
    return { kind: 'unavailable' };
  }
  if (
    target.kind === 'additional' &&
    (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(target.documentId) ||
      !/^(0|[1-9][0-9]{0,19})$/.test(target.expectedRevision) ||
      BigInt(target.expectedRevision) > BigInt(maximumRevision))
  ) {
    return { kind: 'unavailable' };
  }
  const result = await withRetryableAccountAuthority(
    pool,
    { userId: session.userId, session, isolationLevel: 'READ COMMITTED' },
    async (scope): Promise<ReservationOutcome> => {
      const { db, connection } = scope;
      const verified = await sql`SELECT id FROM \`user\` WHERE id = ${session.userId}
        AND BINARY id = BINARY ${session.userId} AND emailVerified = 1 FOR UPDATE`.execute(db);
      if (verified.rows.length !== 1) return { kind: 'denied' };

      const live = await readActiveV2(db, 'admission');
      assertEffectivePolicyV2(live.limits);
      const snapshot = Object.freeze({
        revision: live.revision,
        limits: projectQuotaLimits(live.limits),
      });
      if (target.kind === 'additional') {
        const locked = await sql<{ revision: string }>`SELECT CAST(revision AS CHAR) AS revision
          FROM document WHERE id = ${target.documentId}
          AND BINARY owner_id = BINARY ${session.userId} FOR UPDATE`.execute(db);
        const row = locked.rows[0];
        if (!row) return { kind: 'denied' };
        if (row.revision !== target.expectedRevision) {
          return { kind: 'revision-conflict', currentRevision: row.revision };
        }
      }

      if (!(await readLockedSessionClock(connection, session))) return { kind: 'denied' };
      const clock = await sql<{ now: string }>`SELECT
        LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%d %H:%i:%s.%f'),23) AS now`.execute(db);
      const observedAt = clock.rows[0]?.now;
      if (!observedAt) throw new Error('Database clock unavailable');

      let usage = emptyUsage;
      if (target.kind === 'additional') {
        const eligible = await sql`SELECT id FROM document WHERE id = ${target.documentId}
          AND status = 'DRAFT' AND activated_at IS NULL AND purge_started_at IS NULL
          AND retention_config_revision IS NOT NULL AND retention_days IS NOT NULL
          AND purge_at > CAST(${observedAt} AS DATETIME(3)) FOR UPDATE`.execute(db);
        if (eligible.rows.length !== 1) return { kind: 'invalid-state' };
        usage = await readUsage(db, target.documentId, session.userId, observedAt);
      }
      const quota = checkUploadReservation(snapshot, usage, requestedBytes);
      if (!quota.allowed) return { kind: 'quota-exceeded', violations: quota.violations };

      // Recheck the locked session after quota reads, before any write.
      if (!(await readLockedSessionClock(connection, session))) return { kind: 'denied' };
      // A draft may become due during aggregate reads. Use a fresh database instant
      // for the reservation and reject a due draft before any write.
      const finalClock = await sql<{ now: string }>`SELECT
        LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%d %H:%i:%s.%f'),23) AS now`.execute(db);
      const now = finalClock.rows[0]?.now;
      if (!now) throw new Error('Database clock unavailable');
      if (target.kind === 'additional') {
        const current = await sql`SELECT id FROM document WHERE id = ${target.documentId}
          AND purge_at > CAST(${now} AS DATETIME(3)) FOR UPDATE`.execute(db);
        if (current.rows.length !== 1) return { kind: 'invalid-state' };
      }
      const identity = newObjectIdentity('ORIGINAL');
      const reservationId = randomUUID();
      const documentId = target.kind === 'additional' ? target.documentId : null;
      await sql`INSERT INTO storage_object (id,object_key,kind,state,created_at)
        VALUES (${identity.id},${identity.key},'ORIGINAL','STAGED',${now})`.execute(db);
      await sql`INSERT INTO upload_reservation
        (id,owner_id,document_id,object_id,reserved_bytes,state,config_revision,
         limits_schema_version,limits_json,expires_at,created_at,updated_at)
        VALUES (${reservationId},${session.userId},${documentId},${identity.id},${requestedBytes},
          'RESERVED',${snapshot.revision},${limitsSchemaVersion},${JSON.stringify(snapshot.limits)},
          TIMESTAMPADD(MICROSECOND,${leaseMs * 1000},CAST(${now} AS DATETIME(3))),${now},${now})`.execute(
        db,
      );
      return { kind: 'reserved', reservationId, identity, snapshot, reservedBytes: requestedBytes };
    },
  );
  return result.kind === 'denied' ? result : result.value;
}

export type ReservedAttempt = Extract<ReservationOutcome, { kind: 'reserved' }>;

// Only the staging callback may supply this internal receipt. Returning without a
// committed receipt must abort the PUT. A repeated callback is not a replay grant.
export async function recordUploadReceipt(
  pool: Pool,
  session: SessionIdentity,
  target: Target,
  attempt: ReservedAttempt,
  receipt: PrivateObjectReceipt,
  signal: AbortSignal,
): Promise<void> {
  const identity = verifyObjectIdentity(attempt.identity);
  const expected = verifyObjectReceipt(receipt, attempt.reservedBytes);
  if (identity.kind !== 'ORIGINAL' || expected.byteLength < 5 || signal.aborted) {
    throw new Error('Upload receipt unavailable');
  }
  const result = await withRetryableAccountAuthority(
    pool,
    { userId: session.userId, session, isolationLevel: 'READ COMMITTED' },
    async (scope) => {
      const { db, connection } = scope;
      const verified = await sql`SELECT id FROM \`user\` WHERE id = ${session.userId}
      AND BINARY id = BINARY ${session.userId} AND emailVerified = 1 FOR UPDATE`.execute(db);
      if (verified.rows.length !== 1) throw new Error('Upload receipt unavailable');
      const documentId = target.kind === 'additional' ? target.documentId : null;
      if (target.kind === 'additional') {
        const doc = await sql`SELECT id FROM document WHERE id = ${target.documentId}
        AND BINARY owner_id = BINARY ${session.userId} AND status = 'DRAFT'
        AND revision = CAST(${target.expectedRevision} AS UNSIGNED)
        AND activated_at IS NULL AND purge_started_at IS NULL
        AND retention_config_revision IS NOT NULL AND retention_days IS NOT NULL
        AND purge_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
        if (doc.rows.length !== 1) throw new Error('Upload receipt unavailable');
      }
      const reservation = await sql`SELECT id FROM upload_reservation
      WHERE id = ${attempt.reservationId} AND BINARY owner_id = BINARY ${session.userId}
      AND document_id <=> ${documentId} AND object_id = ${identity.id}
      AND state = 'RESERVED' AND reserved_bytes = ${attempt.reservedBytes}
      AND config_revision = CAST(${attempt.snapshot.revision} AS UNSIGNED)
      AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
      if (reservation.rows.length !== 1) throw new Error('Upload receipt unavailable');
      const object = await sql`SELECT id FROM storage_object WHERE id = ${identity.id}
      AND object_key = ${identity.key} AND kind = 'ORIGINAL' AND state = 'STAGED'
      AND byte_size IS NULL AND sha256 IS NULL AND verified_at IS NULL
      AND delete_after IS NULL FOR UPDATE`.execute(db);
      if (object.rows.length !== 1) throw new Error('Upload receipt requires reconciliation');

      // All authority, object and reservation locks are now held; check time again.
      if (signal.aborted || !(await readLockedSessionClock(connection, session))) {
        throw new Error('Upload receipt unavailable');
      }
      const current =
        await sql`SELECT id FROM upload_reservation WHERE id = ${attempt.reservationId}
      AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
      if (current.rows.length !== 1) throw new Error('Upload receipt unavailable');
      if (documentId !== null) {
        const doc = await sql`SELECT id FROM document WHERE id = ${documentId}
        AND purge_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
        if (doc.rows.length !== 1) throw new Error('Upload receipt unavailable');
      }
      if (signal.aborted) throw new Error('Upload receipt unavailable');
      const updated = await sql`UPDATE storage_object
      SET byte_size = ${expected.byteLength}, sha256 = UNHEX(${expected.sha256}),
        content_type = 'application/pdf'
      WHERE id = ${identity.id} AND state = 'STAGED'
        AND byte_size IS NULL AND sha256 IS NULL`.execute(db);
      if (updated.numAffectedRows !== 1n || signal.aborted) {
        throw new Error('Upload receipt unavailable');
      }
    },
    { signal },
  );
  if (result.kind !== 'authorized') throw new Error('Upload receipt unavailable');
}

// Release quota after a known non-acceptance and completed upload I/O.
// Keep the durable reservation and immutable object identity for the sweeper;
// expiry is not permission to delete storage. Never use after uncertain PUT,
// uncertain transaction outcome, or while an upload worker is still running.
export async function expireRejectedUpload(
  pool: Pool,
  session: SessionIdentity,
  target: Target,
  attempt: ReservedAttempt,
): Promise<boolean> {
  const identity = verifyObjectIdentity(attempt.identity);
  if (identity.kind !== 'ORIGINAL') return false;
  const result = await withRetryableAccountAuthority(
    pool,
    { userId: session.userId, session, isolationLevel: 'READ COMMITTED' },
    async ({ db, connection }) => {
      const documentId = target.kind === 'additional' ? target.documentId : null;
      if (documentId !== null) {
        // The revision may have changed; release only our exact attempt.
        const document = await sql`SELECT id FROM document WHERE id = ${documentId}
          AND BINARY owner_id = BINARY ${session.userId} FOR UPDATE`.execute(db);
        if (document.rows.length !== 1) return false;
      }
      const reservation = await sql`SELECT id FROM upload_reservation
        WHERE id = ${attempt.reservationId} AND BINARY owner_id = BINARY ${session.userId}
          AND document_id <=> ${documentId} AND object_id = ${identity.id}
          AND state = 'RESERVED' AND reserved_bytes = ${attempt.reservedBytes}
          AND config_revision = CAST(${attempt.snapshot.revision} AS UNSIGNED)
          FOR UPDATE`.execute(db);
      if (reservation.rows.length !== 1) return false;
      const object = await sql`SELECT id FROM storage_object WHERE id = ${identity.id}
        AND object_key = ${identity.key} AND kind = 'ORIGINAL' AND state = 'STAGED'
        AND verified_at IS NULL AND delete_after IS NULL FOR UPDATE`.execute(db);
      if (object.rows.length !== 1) return false;
      const reference = await sql`SELECT id FROM document_file WHERE object_id = ${identity.id}
        LIMIT 1 FOR UPDATE`.execute(db);
      if (reference.rows.length !== 0 || !(await readLockedSessionClock(connection, session))) {
        return false;
      }
      await sql`UPDATE upload_reservation
        SET expires_at = LEAST(expires_at, UTC_TIMESTAMP(3)), updated_at = UTC_TIMESTAMP(3)
        WHERE id = ${attempt.reservationId} AND expires_at > UTC_TIMESTAMP(3)`.execute(db);
      return true;
    },
  );
  return result.kind === 'authorized' && result.value;
}
