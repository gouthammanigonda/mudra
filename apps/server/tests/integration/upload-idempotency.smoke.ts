import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { createUploadFingerprinter } from '../../src/domains/documents/upload-idempotency.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import {
  commitUploadCommand,
  probeUploadRetry,
  replayUploadCommand,
} from '../../src/infrastructure/database/upload-idempotency-command.js';
import {
  recordUploadReceipt,
  reserveUpload,
  type Target,
} from '../../src/infrastructure/database/upload-reservation-service.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));
const session = { userId: randomUUID(), sessionId: randomUUID() };
const signal = new AbortController().signal;
const fingerprint = createUploadFingerprinter(Buffer.alloc(32, 7));
const key = randomUUID();
const first = { kind: 'first' as const };
const inspected = {
  receipt: { byteLength: 32, sha256: 'a'.repeat(64) },
  filename: 'synthetic.pdf',
  allowDuplicate: false,
  pages: [
    { media: [0, 0, 200, 300] as const, crop: [0, 0, 200, 300] as const, rotation: 0, userUnit: 1 },
  ],
};
const input = {
  accountId: session.userId,
  target: first,
  key,
  filename: inspected.filename,
  allowDuplicate: false,
};

async function reserve(target: Target) {
  const result = await reserveUpload(pool, session, target, 32, 60_000);
  if (result.kind !== 'reserved') throw new Error('Synthetic reservation unavailable');
  await recordUploadReceipt(pool, session, target, result, inspected.receipt, signal);
  return result;
}

try {
  // Requires the coordinated forward provider; never creates an ad-hoc table.
  await sql`SELECT id FROM idempotency_record LIMIT 0`.execute(db);
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES (${session.userId},'Synthetic',${session.userId + '@example.invalid'},1)`.execute(db);
  await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
    VALUES (${session.sessionId},${session.userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3),${randomUUID()})`.execute(db);

  assert.deepEqual(await probeUploadRetry(pool, fingerprint, session, input), {
    kind: 'authorized',
    value: { kind: 'absent' },
  });
  const [a, b] = await Promise.all([reserve(first), reserve(first)]);
  const outcomes = await Promise.all(
    [a, b].map((attempt) =>
      commitUploadCommand(pool, fingerprint, session, first, key, attempt, inspected, signal),
    ),
  );
  const values = outcomes.map((result) => {
    if (result.kind !== 'authorized') throw new Error('Synthetic command denied');
    return result.value;
  });
  assert.deepEqual(values.map((value) => value.kind).sort(), ['replay-reference', 'written']);
  const written = values.find((value) => value.kind === 'written');
  if (!written || written.kind !== 'written') throw new Error('Missing committed upload');
  const documentId = written.documentId;
  assert.equal(
    (await sql`SELECT id FROM document WHERE owner_id = ${session.userId}`.execute(db)).rows.length,
    1,
  );
  assert.equal(
    (await sql`SELECT id FROM idempotency_record WHERE document_id = ${documentId}`.execute(db))
      .rows.length,
    1,
  );

  const replay = await replayUploadCommand(
    pool,
    fingerprint,
    session,
    input,
    inspected.receipt,
    signal,
  );
  if (replay.kind !== 'authorized' || replay.value.kind !== 'replay-reference') {
    throw new Error('Lost-response replay unavailable');
  }
  assert.equal(replay.value.documentId, documentId);
  assert.deepEqual(replay.value.file, written.file);
  assert.deepEqual(
    await replayUploadCommand(
      pool,
      fingerprint,
      session,
      input,
      { ...inspected.receipt, sha256: 'b'.repeat(64) },
      signal,
    ),
    { kind: 'authorized', value: { kind: 'idempotency-conflict' } },
  );
  const additional = { kind: 'additional' as const, documentId, expectedRevision: '1' };
  const additionalKey = randomUUID();
  const attempt = await reserve(additional);
  const accepted = await commitUploadCommand(
    pool,
    fingerprint,
    session,
    additional,
    additionalKey,
    attempt,
    { ...inspected, allowDuplicate: true },
    signal,
  );
  if (accepted.kind !== 'authorized' || accepted.value.kind !== 'written')
    throw new Error('Additional write unavailable');
  assert.equal(accepted.value.revision, '2');
  const additionalReplay = await replayUploadCommand(
    pool,
    fingerprint,
    session,
    { ...input, target: additional, key: additionalKey, allowDuplicate: true },
    inspected.receipt,
    signal,
  );
  if (additionalReplay.kind !== 'authorized' || additionalReplay.value.kind !== 'replay-reference')
    throw new Error('Stale-revision replay unavailable');
  assert.equal(additionalReplay.value.currentRevision, '2');
  assert.equal(additionalReplay.value.file.id, accepted.value.file.id);

  // Expired records are never silently treated as a new operation.
  const digest = fingerprint(input, inspected.receipt);
  await sql`UPDATE idempotency_record SET expires_at = UTC_TIMESTAMP(3)
    WHERE scope_digest = UNHEX(${digest.scopeDigest}) AND key_digest = UNHEX(${digest.keyDigest})`.execute(
    db,
  );
  assert.deepEqual(
    await replayUploadCommand(pool, fingerprint, session, input, inspected.receipt, signal),
    {
      kind: 'authorized',
      value: { kind: 'expired-key' },
    },
  );
  const fenced = await prepareDeletionFence(pool, session, async () => true);
  assert.equal(fenced.kind, 'account-deletion');
  assert.deepEqual(
    await replayUploadCommand(pool, fingerprint, session, input, inspected.receipt, signal),
    { kind: 'denied' },
  );
  console.info('UPLOAD_DURABLE_IDEMPOTENCY_PASS');
} finally {
  await pool.promise().end();
  await db.destroy();
}
