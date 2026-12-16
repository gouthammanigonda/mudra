import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { seedLimits } from '../../src/domains/runtime-config/limits.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { readReservationSnapshot } from '../../src/infrastructure/database/document-reservation-snapshot.js';
import {
  recordUploadReceipt,
  reserveUpload,
} from '../../src/infrastructure/database/upload-reservation-service.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');

const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));
const userId = randomUUID();
const sessionId = randomUUID();
const session = { userId, sessionId };
const other = { userId: randomUUID(), sessionId: randomUUID() };
const lease = 60_000;

try {
  for (const id of [userId, other.userId]) {
    await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
      VALUES (${id},'Synthetic',${id + '@example.invalid'},1)`.execute(db);
  }
  await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
    VALUES (${sessionId},${userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3),${randomUUID()})`.execute(db);

  await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
    VALUES (${other.sessionId},${other.userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3),${randomUUID()})`.execute(db);

  const first = await reserveUpload(pool, session, { kind: 'first' }, 128, lease);
  assert.equal(first.kind, 'reserved');
  if (first.kind !== 'reserved') throw new Error('First reservation unavailable');
  assert.deepEqual(first.snapshot, { revision: '2', limits: seedLimits });
  assert.deepEqual(await readReservationSnapshot(db, first.reservationId), first.snapshot);
  const pending = await sql`SELECT r.id FROM upload_reservation r
    JOIN storage_object o ON r.object_id = o.id
    WHERE r.id = ${first.reservationId} AND r.document_id IS NULL
      AND BINARY r.owner_id = BINARY ${userId} AND r.state = 'RESERVED'
      AND r.reserved_bytes = 128 AND r.expires_at > UTC_TIMESTAMP(3)
      AND o.state = 'STAGED' AND o.object_key = ${first.identity.key}
      AND o.byte_size IS NULL AND o.sha256 IS NULL`.execute(db);
  assert.equal(pending.rows.length, 1);
  assert.equal(
    (await sql`SELECT id FROM document WHERE owner_id = ${userId}`.execute(db)).rows.length,
    0,
  );
  assert.equal(
    (
      await reserveUpload(
        pool,
        session,
        { kind: 'first' },
        seedLimits.maxPdfBytesPerRequest + 1,
        lease,
      )
    ).kind,
    'quota-exceeded',
  );
  console.info('UPLOAD_FIRST_RESERVATION_PASS');

  const receipt = { byteLength: 32, sha256: 'a'.repeat(64) };
  const signal = new AbortController().signal;
  await assert.rejects(recordUploadReceipt(pool, other, { kind: 'first' }, first, receipt, signal));
  await assert.rejects(
    recordUploadReceipt(
      pool,
      session,
      { kind: 'first' },
      first,
      { ...receipt, byteLength: 129 },
      signal,
    ),
  );
  await recordUploadReceipt(pool, session, { kind: 'first' }, first, receipt, signal);
  const stored = await sql<{ state: string; bytes: string; digest: string }>`SELECT state,
    CAST(byte_size AS CHAR) AS bytes, LOWER(HEX(sha256)) AS digest
    FROM storage_object WHERE id = ${first.identity.id}`.execute(db);
  assert.deepEqual(stored.rows, [{ state: 'STAGED', bytes: '32', digest: receipt.sha256 }]);
  await assert.rejects(
    recordUploadReceipt(pool, session, { kind: 'first' }, first, receipt, signal),
  );
  await assert.rejects(
    recordUploadReceipt(
      pool,
      session,
      { kind: 'first' },
      first,
      { ...receipt, sha256: 'b'.repeat(64) },
      signal,
    ),
  );
  const unchanged = await sql<{ digest: string }>`SELECT LOWER(HEX(sha256)) AS digest
    FROM storage_object WHERE id = ${first.identity.id}`.execute(db);
  assert.equal(unchanged.rows[0]?.digest, receipt.sha256);
  console.info('UPLOAD_DURABLE_RECEIPT_PASS');

  const draft = randomUUID();
  await sql`INSERT INTO document
    (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,
     last_meaningful_at,created_at,updated_at,retention_config_revision,retention_days,purge_at)
    VALUES (${draft},${userId},'DRAFT',1,1,0,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),
      UTC_TIMESTAMP(3),2,30,UTC_TIMESTAMP(3) + INTERVAL 30 DAY)`.execute(db);
  const target = { kind: 'additional' as const, documentId: draft, expectedRevision: '1' };
  const before = await sql`SELECT revision,retention_days,purge_at,last_meaningful_at,updated_at
    FROM document WHERE id = ${draft}`.execute(db);

  assert.deepEqual(
    await reserveUpload(pool, session, { ...target, expectedRevision: '0' }, 1, lease),
    { kind: 'revision-conflict', currentRevision: '1' },
  );
  assert.equal(
    (await reserveUpload(pool, session, { ...target, documentId: randomUUID() }, 1, lease)).kind,
    'denied',
  );

  assert.deepEqual(await reserveUpload(pool, other, target, 1, lease), { kind: 'denied' });

  const bytes = Math.floor(seedLimits.maxPdfBytesPerRequest / 2) + 1;
  const concurrent = await Promise.all([
    reserveUpload(pool, session, target, bytes, lease),
    reserveUpload(pool, session, target, bytes, lease),
  ]);
  assert.deepEqual(concurrent.map((value) => value.kind).sort(), ['quota-exceeded', 'reserved']);
  const admitted = concurrent.find((value) => value.kind === 'reserved');
  if (!admitted || admitted.kind !== 'reserved') throw new Error('Missing admission');
  assert.deepEqual(await readReservationSnapshot(db, admitted.reservationId), first.snapshot);
  const after = await sql`SELECT revision,retention_days,purge_at,last_meaningful_at,updated_at
    FROM document WHERE id = ${draft}`.execute(db);
  assert.deepEqual(after.rows, before.rows);

  await sql`UPDATE upload_reservation SET expires_at = UTC_TIMESTAMP(3)
    WHERE id = ${admitted.reservationId}`.execute(db);
  await assert.rejects(recordUploadReceipt(pool, session, target, admitted, receipt, signal));
  const replacement = await reserveUpload(pool, session, target, bytes, lease);
  assert.equal(replacement.kind, 'reserved');
  assert.equal(
    (await sql`SELECT id FROM upload_reservation WHERE document_id = ${draft}`.execute(db)).rows
      .length,
    2,
  );
  console.info('UPLOAD_RESERVATION_QUOTA_RACE_EXPIRY_PASS');

  await sql`UPDATE document SET purge_at = UTC_TIMESTAMP(3) WHERE id = ${draft}`.execute(db);
  assert.equal((await reserveUpload(pool, session, target, 1, lease)).kind, 'invalid-state');
  const fenced = await prepareDeletionFence(pool, session, async () => true);
  assert.equal(fenced.kind, 'account-deletion');
  assert.deepEqual(await reserveUpload(pool, session, { kind: 'first' }, 128, lease), {
    kind: 'denied',
  });
  if (replacement.kind !== 'reserved') throw new Error('Missing replacement');
  await assert.rejects(recordUploadReceipt(pool, session, target, replacement, receipt, signal));
  console.info('UPLOAD_RESERVATION_DELETION_FENCE_PASS');
} finally {
  await pool.promise().end();
  await db.destroy();
}
