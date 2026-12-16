import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { NativePageObservation } from '../../domains/documents/page-geometry.js';
import {
  verifyObjectIdentity,
  verifyObjectReceipt,
  type PrivateObjectReceipt,
} from '../../domains/documents/private-object.js';
import { checkUploadAcceptance } from '../../domains/documents/upload-quota.js';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';
import {
  readLockedSessionClock,
  type SessionIdentity,
} from '../../domains/identity/session-activity.js';
import { maximumRevision } from '../../domains/runtime-config/limits.js';
import {
  advanceDraftRetention,
  assertEffectivePolicyV2,
  pinRetention,
} from '../../domains/runtime-config/retention-policy.js';
import { readReservationSnapshot } from './document-reservation-snapshot.js';
import { readActiveV2 } from './runtime-config-repository.js';
import {
  emptyUsage,
  readUsage,
  type ReservedAttempt,
  type Target,
} from './upload-reservation-service.js';

const decimalScale = 1_000_000n;
const maxScaled = 999_999_999_999_999_999n;

// CON-06 development quantization candidate. Round the decimal representation
// once, half away from zero; never let MySQL silently clamp or round a value.
function scaledDecimal(value: number): bigint {
  if (!Number.isFinite(value)) throw new Error('Invalid page geometry');
  const parts = Math.abs(value)
    .toString()
    .match(/^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/);
  if (!parts?.[1]) throw new Error('Invalid page geometry');
  const fraction = parts[2] ?? '';
  const digits = BigInt(parts[1] + fraction);
  const shift = 6 + Number(parts[3] ?? 0) - fraction.length;
  let scaled: bigint;
  if (shift >= 0) {
    scaled = digits * 10n ** BigInt(shift);
  } else {
    const divisor = 10n ** BigInt(-shift);
    scaled = (digits + divisor / 2n) / divisor;
  }
  if (scaled > maxScaled) throw new Error('Page geometry exceeds persistence range');
  return value < 0 ? -scaled : scaled;
}

function decimal(scaled: bigint): string {
  const magnitude = scaled < 0n ? -scaled : scaled;
  return (
    (scaled < 0n ? '-' : '') +
    (magnitude / decimalScale).toString() +
    '.' +
    (magnitude % decimalScale).toString().padStart(6, '0')
  );
}

function boxValues(box: NativePageObservation['media']) {
  if (box.length !== 4 || !box.every(Number.isFinite)) throw new Error('Invalid page geometry');
  const [left, bottom, right, top] = box;
  const x = scaledDecimal(left);
  const y = scaledDecimal(bottom);
  const width = scaledDecimal(right - left);
  const height = scaledDecimal(top - bottom);
  if (width <= 0n || height <= 0n) throw new Error('Collapsed page geometry');
  return { x, y, width, height };
}

export function serializeNativePage(page: NativePageObservation) {
  const media = boxValues(page.media);
  const crop = boxValues(page.crop);
  const userUnit = scaledDecimal(page.userUnit);
  if (
    userUnit <= 0n ||
    ![0, 90, 180, 270].includes(page.rotation) ||
    media.x >= crop.x + crop.width ||
    crop.x >= media.x + media.width ||
    media.y >= crop.y + crop.height ||
    crop.y >= media.y + media.height
  ) {
    throw new Error('Invalid persisted visible geometry');
  }
  const rect = (box: ReturnType<typeof boxValues>) => ({
    x: decimal(box.x),
    y: decimal(box.y),
    width: decimal(box.width),
    height: decimal(box.height),
  });
  return {
    mediaBox: rect(media),
    cropBox: rect(crop),
    rotation: page.rotation,
    userUnit: decimal(userUnit),
  };
}

type InspectedUpload = Readonly<{
  receipt: PrivateObjectReceipt;
  pages: readonly NativePageObservation[];
  filename: string;
  allowDuplicate: boolean;
}>;

function mysqlTime(instant: string) {
  return instant.slice(0, -1).replace('T', ' ');
}

// Internal transaction participant, NOT a complete command or route. The caller
// must hold withAccountAuthority for this exact session, obtain the receipt and
// agreed pages from successful independent storage readback + PDF inspection,
// and persist the operation-key result in this same transaction before commit.
// There is deliberately no public invocation, network I/O or retry here.
export async function writeAcceptedUpload(
  scope: AccountAuthorityScope,
  session: SessionIdentity,
  target: Target,
  attempt: ReservedAttempt,
  inspected: InspectedUpload,
  signal: AbortSignal,
) {
  const { db, connection } = scope;
  const identity = verifyObjectIdentity(attempt.identity);
  const receipt = verifyObjectReceipt(inspected.receipt, attempt.reservedBytes);
  if (
    identity.kind !== 'ORIGINAL' ||
    receipt.byteLength < 5 ||
    inspected.pages.length < 1 ||
    inspected.pages.length > 50 ||
    inspected.filename.length === 0 ||
    [...inspected.filename].length > 255 ||
    [...inspected.filename].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) ||
    signal.aborted
  ) {
    throw new Error('Invalid inspected upload');
  }
  const geometry = inspected.pages.map(serializeNativePage);
  const verified = await sql`SELECT id FROM \`user\` WHERE id = ${session.userId}
    AND BINARY id = BINARY ${session.userId} AND emailVerified = 1 FOR UPDATE`.execute(db);
  if (verified.rows.length !== 1) throw new Error('Upload acceptance denied');

  const live = await readActiveV2(db, 'admission');
  assertEffectivePolicyV2(live.limits);
  const documentId = target.kind === 'additional' ? target.documentId : randomUUID();
  let prior:
    | { revision: string; config_revision: string; days: number; purge_at: string }
    | undefined;
  if (target.kind === 'additional') {
    const locked = await sql<{
      revision: string;
      config_revision: string;
      days: number;
      purge_at: string;
    }>`SELECT CAST(revision AS CHAR) AS revision,
      CAST(retention_config_revision AS CHAR) AS config_revision, retention_days AS days,
      CONCAT(LEFT(DATE_FORMAT(purge_at, '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS purge_at
      FROM document WHERE id = ${documentId} AND BINARY owner_id = BINARY ${session.userId}
        AND status = 'DRAFT' AND activated_at IS NULL AND purge_started_at IS NULL
        AND retention_config_revision IS NOT NULL AND retention_days IS NOT NULL
        AND purge_at IS NOT NULL FOR UPDATE`.execute(db);
    prior = locked.rows[0];
    if (!prior) throw new Error('Upload acceptance denied');
    if (prior.revision !== target.expectedRevision) {
      return { kind: 'revision-conflict' as const, currentRevision: prior.revision };
    }
    if (prior.revision === maximumRevision) throw new Error('Document revision exhausted');
  }

  const reservationDocument = target.kind === 'first' ? null : documentId;
  const reservation = await sql`SELECT id FROM upload_reservation
    WHERE id = ${attempt.reservationId} AND BINARY owner_id = BINARY ${session.userId}
      AND document_id <=> ${reservationDocument} AND object_id = ${identity.id}
      AND reserved_bytes = ${attempt.reservedBytes} AND state = 'RESERVED'
      AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
  if (reservation.rows.length !== 1) throw new Error('Upload reservation unavailable');
  const object = await sql`SELECT id FROM storage_object WHERE id = ${identity.id}
    AND object_key = ${identity.key} AND kind = 'ORIGINAL' AND state = 'STAGED'
    AND byte_size = ${receipt.byteLength} AND sha256 = UNHEX(${receipt.sha256})
    AND content_type = 'application/pdf' AND verified_at IS NULL
    AND delete_after IS NULL FOR UPDATE`.execute(db);
  if (object.rows.length !== 1) throw new Error('Stored receipt unavailable');
  const pinned = await readReservationSnapshot(db, attempt.reservationId);
  if (pinned.revision !== attempt.snapshot.revision)
    throw new Error('Reservation snapshot mismatch');

  const clock = await sql<{ now: string }>`SELECT
    CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS now`.execute(db);
  const now = clock.rows[0]?.now;
  if (!now) throw new Error('Database clock unavailable');
  const usage = prior
    ? await readUsage(db, documentId, session.userId, mysqlTime(now), attempt.reservationId)
    : emptyUsage;
  const quota = checkUploadAcceptance(
    pinned,
    usage,
    attempt.reservedBytes,
    receipt.byteLength,
    geometry.length,
  );
  if (!quota.allowed) return { kind: 'quota-exceeded' as const, violations: quota.violations };

  let duplicate = false;
  if (prior) {
    const positions = await sql<{ position: number }>`SELECT position FROM document_file
      WHERE document_id = ${documentId} ORDER BY position FOR UPDATE`.execute(db);
    if (
      positions.rows.length !== usage.acceptedFiles ||
      positions.rows.some((row, i) => row.position !== i)
    ) {
      throw new Error('Document positions require reconciliation');
    }
    const match = await sql`SELECT f.id FROM document_file f JOIN storage_object o
      ON o.id = f.object_id WHERE f.document_id = ${documentId}
      AND o.sha256 = UNHEX(${receipt.sha256}) AND o.byte_size = ${receipt.byteLength}
      LIMIT 1`.execute(db);
    duplicate = match.rows.length !== 0;
    if (duplicate && !inspected.allowDuplicate) return { kind: 'duplicate-confirmation' as const };
  }

  if (signal.aborted || !(await readLockedSessionClock(connection, session))) {
    throw new Error('Upload acceptance denied');
  }
  const finalClock = await sql<{ now: string }>`SELECT
    CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS now
    FROM upload_reservation WHERE id = ${attempt.reservationId}
      AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
  const acceptedAt = finalClock.rows[0]?.now;
  if (!acceptedAt || signal.aborted) throw new Error('Upload reservation unavailable');

  const pin = prior
    ? advanceDraftRetention(
        { configRevision: prior.config_revision, days: prior.days, purgeAt: prior.purge_at },
        acceptedAt,
      )
    : pinRetention('DRAFT', live.limits, live.revision, acceptedAt);
  const revision = prior ? (BigInt(prior.revision) + 1n).toString() : '1';
  const time = mysqlTime(acceptedAt);
  if (!prior) {
    await sql`INSERT INTO document
      (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,
       last_meaningful_at,created_at,updated_at,retention_config_revision,retention_days,purge_at)
      VALUES (${documentId},${session.userId},'DRAFT',1,1,0,0,
        ${time},${time},${time},${pin.configRevision},${pin.days},${mysqlTime(pin.purgeAt)})`.execute(
      db,
    );
  }
  const promoted = await sql`UPDATE storage_object SET state = 'VERIFIED', verified_at = ${time}
    WHERE id = ${identity.id} AND state = 'STAGED'`.execute(db);
  if (promoted.numAffectedRows !== 1n) throw new Error('Object promotion unavailable');
  const fileId = randomUUID();
  const position = usage.acceptedFiles;
  await sql`INSERT INTO document_file (id,document_id,object_id,filename,position,page_count,created_at)
    VALUES (${fileId},${documentId},${identity.id},${inspected.filename},${position},
      ${geometry.length},${time})`.execute(db);
  const pages = geometry.map((page, sourcePageIndex) => ({
    id: randomUUID(),
    fileId,
    sourcePageIndex,
    ...page,
  }));
  for (const page of pages) {
    const { mediaBox: m, cropBox: c } = page;
    await sql`INSERT INTO document_page
      (id,document_id,file_id,source_page_index,media_x,media_y,media_width,media_height,
       crop_x,crop_y,crop_width,crop_height,rotation,user_unit)
      VALUES (${page.id},${documentId},${fileId},${page.sourcePageIndex},
        ${m.x},${m.y},${m.width},${m.height},${c.x},${c.y},${c.width},${c.height},
        ${page.rotation},${page.userUnit})`.execute(db);
  }
  if (prior) {
    const updated = await sql`UPDATE document SET revision = ${revision},
      last_meaningful_at = ${time}, updated_at = ${time}, purge_at = ${mysqlTime(pin.purgeAt)}
      WHERE id = ${documentId} AND revision = CAST(${prior.revision} AS UNSIGNED)`.execute(db);
    if (updated.numAffectedRows !== 1n) throw new Error('Document revision unavailable');
  }
  const removed =
    await sql`DELETE FROM upload_reservation WHERE id = ${attempt.reservationId}`.execute(db);
  if (removed.numAffectedRows !== 1n || signal.aborted) {
    throw new Error('Upload acceptance unavailable');
  }
  return {
    kind: 'written' as const,
    documentId,
    revision,
    duplicateWarning: duplicate,
    file: {
      id: fileId,
      filename: inspected.filename,
      position,
      byteSize: receipt.byteLength,
      pages,
    },
  };
}
