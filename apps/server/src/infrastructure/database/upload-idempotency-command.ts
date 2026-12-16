import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { Pool } from 'mysql2';
import {
  sameUploadFingerprint,
  uploadResultRefSchema,
  type UploadDigests,
  type UploadOperationTarget,
  type createUploadFingerprinter,
} from '../../domains/documents/upload-idempotency.js';
import {
  withAccountAuthority,
  type AccountAuthorityScope,
} from '../../domains/identity/account-authority.js';
import type { PrivateObjectReceipt } from '../../domains/documents/private-object.js';
import {
  readLockedSessionClock,
  type SessionIdentity,
} from '../../domains/identity/session-activity.js';
import type { ReservedAttempt } from './upload-reservation-service.js';
import { writeAcceptedUpload } from './upload-acceptance-write.js';
import type { RuntimeConfigDb } from './runtime-config-repository.js';

type InspectedUpload = Parameters<typeof writeAcceptedUpload>[4];
type RecordRow = {
  id: string;
  document_id: string | null;
  fingerprint: string;
  result_ref: unknown;
  live: number;
};

async function lookup(
  db: RuntimeConfigDb,
  digests: Pick<UploadDigests, 'scopeDigest' | 'operation' | 'keyDigest'>,
  lock: boolean,
) {
  const suffix = lock ? sql`FOR UPDATE` : sql``;
  const result = await sql<RecordRow>`SELECT id, document_id,
    LOWER(HEX(request_fingerprint)) AS fingerprint,
    CASE WHEN JSON_STORAGE_SIZE(result_ref) <= 1024 THEN result_ref END AS result_ref,
    expires_at > UTC_TIMESTAMP(3) AS live
    FROM idempotency_record WHERE scope_digest = UNHEX(${digests.scopeDigest})
      AND operation = ${digests.operation} AND key_digest = UNHEX(${digests.keyDigest}) ${suffix}`.execute(
    db,
  );
  if (result.rows.length > 1) throw new Error('Invalid upload result state');
  return result.rows[0];
}

type UploadRequestIdentity = Parameters<ReturnType<typeof createUploadFingerprinter>>[0];

async function replayWithinAuthority(
  scope: AccountAuthorityScope,
  session: SessionIdentity,
  target: UploadOperationTarget,
  digests: UploadDigests,
  signal: AbortSignal,
) {
  const { db, connection } = scope;
  // The shared account lock serializes same-actor writers. A replay first
  // resolves the document then takes its lock before locking the result row.
  const observed = await lookup(db, digests, false);
  if (observed) {
    if (
      !observed.document_id ||
      (target.kind === 'additional' && target.documentId !== observed.document_id)
    ) {
      throw new Error('Invalid upload result scope');
    }
    const documentId = observed.document_id;
    const doc = await sql<{ revision: string }>`SELECT CAST(revision AS CHAR) AS revision
      FROM document WHERE id = ${documentId} AND BINARY owner_id = BINARY ${session.userId}
        AND purge_started_at IS NULL
        AND (purge_at IS NULL OR purge_at > UTC_TIMESTAMP(3)) FOR UPDATE`.execute(db);
    if (doc.rows.length !== 1) return { kind: 'denied' as const };
    const record = await lookup(db, digests, true);
    if (!record || record.id !== observed.id || record.document_id !== documentId) {
      throw new Error('Upload result requires reconciliation');
    }
    // Never treat a still-present expired record as a new command.
    if (record.live !== 1) return { kind: 'expired-key' as const };
    if (!sameUploadFingerprint(record.fingerprint, digests.requestFingerprint)) {
      return { kind: 'idempotency-conflict' as const };
    }
    const ref = uploadResultRefSchema.parse(
      typeof record.result_ref === 'string' ? JSON.parse(record.result_ref) : record.result_ref,
    );
    const file = await sql<{
      id: string;
      filename: string;
      position: number;
      page_count: number;
      byte_size: string;
    }>`SELECT f.id, f.filename, f.position, f.page_count, CAST(o.byte_size AS CHAR) AS byte_size
      FROM document_file f JOIN storage_object o
      ON o.id = f.object_id WHERE f.id = ${ref.fileId} AND f.document_id = ${documentId}
        AND o.kind = 'ORIGINAL' AND o.state = 'VERIFIED' FOR UPDATE`.execute(db);
    if (file.rows.length !== 1 || !(await readLockedSessionClock(connection, session))) {
      return { kind: 'denied' as const };
    }
    const row = file.rows[0]!;
    const pages = await sql<{
      id: string;
      source_page_index: number;
      media_x: string;
      media_y: string;
      media_width: string;
      media_height: string;
      crop_x: string;
      crop_y: string;
      crop_width: string;
      crop_height: string;
      rotation: number;
      user_unit: string;
    }>`SELECT id, source_page_index, CAST(media_x AS CHAR) AS media_x,
      CAST(media_y AS CHAR) AS media_y, CAST(media_width AS CHAR) AS media_width,
      CAST(media_height AS CHAR) AS media_height, CAST(crop_x AS CHAR) AS crop_x,
      CAST(crop_y AS CHAR) AS crop_y, CAST(crop_width AS CHAR) AS crop_width,
      CAST(crop_height AS CHAR) AS crop_height, rotation, CAST(user_unit AS CHAR) AS user_unit
      FROM document_page WHERE document_id = ${documentId} AND file_id = ${ref.fileId}
      ORDER BY source_page_index LIMIT 51 FOR UPDATE`.execute(db);
    const byteSize = Number(row.byte_size);
    if (
      !Number.isSafeInteger(byteSize) ||
      byteSize < 1 ||
      byteSize > 25_000_000 ||
      pages.rows.length < 1 ||
      pages.rows.length > 50 ||
      pages.rows.length !== row.page_count ||
      pages.rows.some((page, i) => page.source_page_index !== i)
    ) {
      throw new Error('Upload result requires reconciliation');
    }
    const projection = {
      id: row.id,
      filename: row.filename,
      position: row.position,
      byteSize,
      pages: pages.rows.map((page) => ({
        id: page.id,
        fileId: row.id,
        sourcePageIndex: page.source_page_index,
        mediaBox: {
          x: page.media_x,
          y: page.media_y,
          width: page.media_width,
          height: page.media_height,
        },
        cropBox: {
          x: page.crop_x,
          y: page.crop_y,
          width: page.crop_width,
          height: page.crop_height,
        },
        rotation: page.rotation,
        userUnit: page.user_unit,
      })),
    };
    if (!(await readLockedSessionClock(connection, session))) return { kind: 'denied' as const };
    const current = await sql<{ revision: string }>`SELECT CAST(revision AS CHAR) AS revision
      FROM document WHERE id = ${documentId} AND purge_started_at IS NULL
        AND (purge_at IS NULL OR purge_at > UTC_TIMESTAMP(3)) FOR UPDATE`.execute(db);
    const liveRecord = await lookup(db, digests, true);
    if (current.rows.length !== 1 || liveRecord?.live !== 1 || signal.aborted) {
      return { kind: 'denied' as const };
    }
    // Return a freshly read, currently authorized projection, not cached private data.
    return {
      kind: 'replay-reference' as const,
      documentId,
      currentRevision: current.rows[0]!.revision,
      result: ref,
      file: projection,
    };
  }

  return { kind: 'absent' as const };
}

// Probe only selects the existing retry path; it never establishes replay
// permission or fingerprint equality. Actual bounded byte ingress is required.
export async function probeUploadRetry(
  pool: Pool,
  fingerprinter: ReturnType<typeof createUploadFingerprinter>,
  session: SessionIdentity,
  input: UploadRequestIdentity,
) {
  if (input.accountId !== session.userId) return { kind: 'denied' as const };
  const identity = fingerprinter.identify(input);
  return withAccountAuthority(pool, { userId: session.userId, session }, async ({ db }) => {
    const verified = await sql`SELECT id FROM \`user\` WHERE id = ${session.userId}
      AND BINARY id = BINARY ${session.userId} AND emailVerified = 1 FOR UPDATE`.execute(db);
    if (verified.rows.length !== 1) return { kind: 'denied' as const };
    const found = await lookup(db, identity, false);
    return { kind: found ? ('present' as const) : ('absent' as const) };
  });
}

// A replay does not need a new reservation or a second private object.
export async function replayUploadCommand(
  pool: Pool,
  fingerprinter: ReturnType<typeof createUploadFingerprinter>,
  session: SessionIdentity,
  input: UploadRequestIdentity,
  receipt: PrivateObjectReceipt,
  signal: AbortSignal,
) {
  if (input.accountId !== session.userId || signal.aborted) return { kind: 'denied' as const };
  const digests = fingerprinter(input, receipt);
  return withAccountAuthority(pool, { userId: session.userId, session }, async (scope) => {
    const verified = await sql`SELECT id FROM \`user\` WHERE id = ${session.userId}
      AND BINARY id = BINARY ${session.userId} AND emailVerified = 1 FOR UPDATE`.execute(scope.db);
    if (verified.rows.length !== 1) return { kind: 'denied' as const };
    return replayWithinAuthority(scope, session, input.target, digests, signal);
  });
}

// This internal command is not mounted. The schema is provided by the shared
// migration owner. The caller must supply independently verified stored bytes,
// inspected geometry and a deployment-compatible dedicated fingerprint key.
// No blind retry, provider I/O or cleanup outside the existing authority protocol.
export async function commitUploadCommand(
  pool: Pool,
  fingerprinter: ReturnType<typeof createUploadFingerprinter>,
  session: SessionIdentity,
  target: UploadOperationTarget,
  operationKey: string,
  attempt: ReservedAttempt,
  inspected: InspectedUpload,
  signal: AbortSignal,
) {
  const digests = fingerprinter(
    {
      accountId: session.userId,
      target,
      key: operationKey,
      filename: inspected.filename,
      allowDuplicate: inspected.allowDuplicate,
    },
    inspected.receipt,
  );
  return withAccountAuthority(pool, { userId: session.userId, session }, async (scope) => {
    const { db } = scope;
    if (signal.aborted) throw new Error('Upload command unavailable');
    const verified = await sql`SELECT id FROM \`user\` WHERE id = ${session.userId}
      AND BINARY id = BINARY ${session.userId} AND emailVerified = 1 FOR UPDATE`.execute(db);
    if (verified.rows.length !== 1) return { kind: 'denied' as const };

    const replay = await replayWithinAuthority(scope, session, target, digests, signal);
    if (replay.kind !== 'absent') return replay;

    const write = await writeAcceptedUpload(scope, session, target, attempt, inspected, signal);
    if (write.kind !== 'written') return write;
    const ref = uploadResultRefSchema.parse({
      fileId: write.file.id,
      revision: write.revision,
      duplicateWarning: write.duplicateWarning,
    });
    // Same physical transaction as every document/file/page/object/reservation
    // write. Any insert failure rolls all of them back. Unique constraint is
    // mandatory; never ignore a collision or replace the original result.
    const saved = await sql`INSERT INTO idempotency_record
      (id,document_id,scope_digest,operation,key_digest,request_fingerprint,result_ref,created_at,expires_at)
      VALUES (${randomUUID()},${write.documentId},UNHEX(${digests.scopeDigest}),${digests.operation},
        UNHEX(${digests.keyDigest}),UNHEX(${digests.requestFingerprint}),${JSON.stringify(ref)},
        UTC_TIMESTAMP(3),UTC_TIMESTAMP(3) + INTERVAL 24 HOUR)`.execute(db);
    if (saved.numAffectedRows !== 1n || signal.aborted) {
      throw new Error('Upload result unavailable');
    }
    return write;
  });
}
