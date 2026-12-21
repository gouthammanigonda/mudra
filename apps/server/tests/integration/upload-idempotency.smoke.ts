import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { getPresetEditableTheme } from '@mudra/design-tokens';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { seedCleanupFixture, rehearseCleanup } from './cleanup-rehearsal.js';
import { loadConfig } from '../../src/app/config.js';
import { createUploadFingerprinter } from '../../src/domains/documents/upload-idempotency.js';
import { withAccountTransaction } from '../../src/domains/identity/account-authority.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createThemeFingerprinter } from '../../src/domains/themes/theme-idempotency.js';
import { createTheme } from '../../src/infrastructure/database/theme-repository.js';
import { insertIdempotencyRecord } from '../../src/infrastructure/database/idempotency-record.js';
import { resolveOwnerDraftOriginal } from '../../src/infrastructure/database/owner-original-read.js';
import { createUploadReplayCleanup } from '../../src/infrastructure/database/upload-replay-cleanup.js';
import {
  inspectFencedDraftCleanup,
  inspectFencedUploadReservation,
} from '../../src/infrastructure/database/document-cleanup-inspection.js';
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

  // Owner original resolution is an internal projection, not a URL or stream grant.
  const resolveOriginal = (fileId = written.file.id) =>
    resolveOwnerDraftOriginal(pool, session, documentId, fileId);
  const original = await resolveOriginal();
  if (original.kind !== 'available') assert.fail('Expected verified owner original');
  assert.deepEqual(original.receipt, inspected.receipt);
  assert.equal(original.identity.kind, 'ORIGINAL');
  assert.equal(original.identity.key, 'v1/original/' + original.identity.id);
  const additionalOriginal = await resolveOriginal(accepted.value.file.id);
  assert.equal(additionalOriginal.kind, 'available');
  assert.deepEqual(await resolveOriginal(randomUUID()), { kind: 'denied' });
  assert.deepEqual(await resolveOriginal('not-a-uuid'), { kind: 'denied' });
  assert.deepEqual(await resolveOwnerDraftOriginal(pool, session, randomUUID(), written.file.id), {
    kind: 'denied',
  });
  const unrelated = { userId: randomUUID(), sessionId: randomUUID() };
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES (${unrelated.userId},'Synthetic',${unrelated.userId + '@example.invalid'},1)`.execute(
    db,
  );
  await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
    VALUES (${unrelated.sessionId},${unrelated.userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3),${randomUUID()})`.execute(db);
  assert.deepEqual(await resolveOwnerDraftOriginal(pool, unrelated, documentId, written.file.id), {
    kind: 'denied',
  });
  assert.deepEqual(
    await resolveOwnerDraftOriginal(
      pool,
      { ...session, sessionId: unrelated.sessionId },
      documentId,
      written.file.id,
    ),
    { kind: 'denied' },
  );
  await sql`UPDATE \`user\` SET emailVerified = 0 WHERE id = ${session.userId}`.execute(db);
  assert.deepEqual(await resolveOriginal(), { kind: 'denied' });
  await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${session.userId}`.execute(db);
  await sql`UPDATE session SET expiresAt = UTC_TIMESTAMP(3) WHERE id = ${session.sessionId}`.execute(
    db,
  );
  assert.deepEqual(await resolveOriginal(), { kind: 'denied' });
  await sql`UPDATE session SET expiresAt = UTC_TIMESTAMP(3) + INTERVAL 1 DAY
    WHERE id = ${session.sessionId}`.execute(db);
  const [retention] = (
    await sql<{ purge_deadline: string }>`SELECT CAST(purge_at AS CHAR) AS purge_deadline
    FROM document WHERE id = ${documentId}`.execute(db)
  ).rows;
  assert.ok(retention?.purge_deadline);
  await sql`UPDATE document SET purge_at = UTC_TIMESTAMP(3) WHERE id = ${documentId}`.execute(db);
  assert.deepEqual(await resolveOriginal(), { kind: 'denied' });
  await sql`UPDATE document SET purge_at = ${retention.purge_deadline}, purge_started_at = UTC_TIMESTAMP(3)
    WHERE id = ${documentId}`.execute(db);
  assert.deepEqual(await resolveOriginal(), { kind: 'denied' });
  await sql`UPDATE document SET purge_started_at = NULL WHERE id = ${documentId}`.execute(db);
  await sql`UPDATE document SET status = 'AWAITING' WHERE id = ${documentId}`.execute(db);
  assert.deepEqual(await resolveOriginal(), { kind: 'denied' });
  await sql`UPDATE document SET status = 'DRAFT' WHERE id = ${documentId}`.execute(db);
  await sql`UPDATE storage_object SET state = 'DELETING' WHERE id = ${original.identity.id}`.execute(
    db,
  );
  assert.deepEqual(await resolveOriginal(), { kind: 'unavailable' });
  await sql`UPDATE storage_object SET state = 'VERIFIED', object_key = ${'v1/original/' + randomUUID()}
    WHERE id = ${original.identity.id}`.execute(db);
  assert.deepEqual(await resolveOriginal(), { kind: 'unavailable' });
  await sql`UPDATE storage_object SET object_key = ${original.identity.key}
    WHERE id = ${original.identity.id}`.execute(db);
  await sql`UPDATE storage_object SET byte_size = 0 WHERE id = ${original.identity.id}`.execute(db);
  assert.deepEqual(await resolveOriginal(), { kind: 'unavailable' });
  await sql`UPDATE storage_object SET byte_size = ${original.receipt.byteLength}
    WHERE id = ${original.identity.id}`.execute(db);
  // A retained draft can expire while waiting for the verified object's lock.
  // Hold only the object from another connection, then let the resolver proceed.
  await sql`UPDATE document SET purge_at = UTC_TIMESTAMP(3) + INTERVAL 2 SECOND
    WHERE id = ${documentId}`.execute(db);
  const blocker = await pool.promise().getConnection();
  let read: Promise<Awaited<ReturnType<typeof resolveOriginal>>> | undefined;
  try {
    await blocker.beginTransaction();
    await blocker.execute('SELECT id FROM storage_object WHERE id = ? FOR UPDATE', [
      original.identity.id,
    ]);
    let settled = false;
    read = resolveOriginal().finally(() => {
      settled = true;
    });
    void read.catch(() => {});
    await delay(100);
    assert.equal(settled, false);
    await delay(2100);
    assert.equal(settled, false);
    await blocker.commit();
  } finally {
    await blocker.rollback();
    blocker.release();
  }
  assert.deepEqual(await read, { kind: 'denied' });
  await sql`UPDATE document SET purge_at = ${retention.purge_deadline} WHERE id = ${documentId}`.execute(
    db,
  );
  assert.deepEqual(await resolveOriginal(), original);
  console.info('OWNER_DRAFT_ORIGINAL_ACCESS_PASS');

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
  const previous = createUploadFingerprinter(Buffer.alloc(32, 6));
  const other = createUploadFingerprinter(Buffer.alloc(32, 7));
  const otherAccountId = randomUUID();
  const additionalInput = { ...input, target: additional, allowDuplicate: true };
  const oldFirst = previous({ ...input, key: randomUUID() }, inspected.receipt);
  const oldAdditional = previous({ ...additionalInput, key: randomUUID() }, inspected.receipt);
  // A synthetic unrelated actor scope sharing the same document FK must survive.
  const foreign = other(
    { ...additionalInput, accountId: otherAccountId, key: randomUUID() },
    inspected.receipt,
  );
  const ref = { fileId: accepted.value.file.id, revision: '2', duplicateWarning: true };
  const transaction = (work: Parameters<typeof withAccountTransaction<void>>[2]) =>
    withAccountTransaction(pool, { userId: session.userId }, work);
  await transaction(async ({ db: pinned }) => {
    for (const command of [oldFirst, oldAdditional, foreign]) {
      await insertIdempotencyRecord(pinned, command, documentId, ref);
    }
  });
  const replayRows = async () =>
    (
      await sql`SELECT id, operation, HEX(scope_digest) AS scope FROM idempotency_record
        WHERE document_id = ${documentId} ORDER BY id`.execute(db)
    ).rows;
  const beforeCleanup = await replayRows();
  assert.equal(beforeCleanup.length, 5);
  assert.throws(() => createUploadReplayCleanup([]), /scope inventory unavailable/);
  const cleanup = createUploadReplayCleanup([fingerprint, previous]);
  await assert.rejects(
    transaction((scope) =>
      cleanup(scope, {
        kind: 'account-deletion',
        accountId: session.userId,
        intentId: randomUUID(),
        preparedAt: new Date().toISOString(),
      }),
    ),
    /Matching account deletion fence required/,
  );
  assert.deepEqual(await replayRows(), beforeCleanup);

  const unstarted = await reserveUpload(pool, session, first, 32, 60_000);
  if (unstarted.kind !== 'reserved') assert.fail('Expected unstarted reservation');
  const pendingTarget = { ...additional, expectedRevision: '2' };
  const pending = await reserve(pendingTarget);
  const firstPending = await reserve(first);

  // The integration candidate uses one actual account for theme and upload references.
  const theme = await createTheme(
    pool,
    session,
    createThemeFingerprinter(Buffer.alloc(32, 9)),
    randomUUID(),
    {
      name: 'Combined recovery fixture',
      basePreset: 'Light',
      schemaVersion: 1,
      tokens: { ...getPresetEditableTheme('Light'), uiFamily: 'system' },
      apply: true,
      expectedPreferenceRevision: '0',
    },
  );
  if (theme.kind !== 'authorized') assert.fail('Expected synthetic theme before fence');
  const themeId = theme.value.theme.id;
  // Fixture only: an activated, still-attached request shares the draft's original bytes.
  const retainedDocument = randomUUID();
  const retainedFile = randomUUID();
  await db.transaction().execute(async (tx) => {
    await sql`INSERT INTO document
      (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,
       last_meaningful_at,created_at,updated_at,activated_at)
      VALUES (${retainedDocument},${session.userId},'AWAITING',1,1,0,0,
        UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(tx);
    await sql`INSERT INTO document_file
      (id,document_id,object_id,filename,position,page_count,created_at)
      SELECT ${retainedFile},${retainedDocument},object_id,filename,0,page_count,created_at
      FROM document_file WHERE id = ${written.file.id}`.execute(tx);
    await sql`INSERT INTO document_page
      (id,document_id,file_id,source_page_index,media_x,media_y,media_width,media_height,
       crop_x,crop_y,crop_width,crop_height,rotation,user_unit)
      SELECT ${randomUUID()},${retainedDocument},${retainedFile},source_page_index,
        media_x,media_y,media_width,media_height,crop_x,crop_y,crop_width,crop_height,rotation,user_unit
      FROM document_page WHERE file_id = ${written.file.id}`.execute(tx);
  });
  const retainedRows = () =>
    sql<{ object_id: string; owner_id: string; status: string }>`
      SELECT f.object_id, d.owner_id, d.status FROM document d
      JOIN document_file f ON f.document_id = d.id
      JOIN document_page p ON p.document_id = d.id AND p.file_id = f.id
      WHERE d.id = ${retainedDocument} AND f.id = ${retainedFile} AND d.activated_at IS NOT NULL
      AND p.source_page_index = 0`.execute(db);
  const retainedBefore = (await retainedRows()).rows;
  assert.equal(retainedBefore.length, 1);
  const sharedObject = retainedBefore[0]!.object_id;

  const fenced = await prepareDeletionFence(pool, session, async () => true);
  if (!fenced) assert.fail('Expected committed deletion fence');
  assert.equal(fenced.kind, 'account-deletion');
  assert.deepEqual(await resolveOriginal(), { kind: 'denied' });
  console.info('OWNER_DRAFT_ORIGINAL_FENCE_DENIAL_PASS');
  assert.deepEqual(
    await replayUploadCommand(pool, fingerprint, session, input, inspected.receipt, signal),
    { kind: 'denied' },
  );
  console.info('UPLOAD_DURABLE_IDEMPOTENCY_PASS');

  await assert.rejects(
    transaction((scope) => cleanup(scope, { ...fenced, intentId: randomUUID() })),
    /Matching account deletion fence required/,
  );
  await assert.rejects(
    transaction(async (scope) => {
      await cleanup.inspect(scope, { ...fenced, intentId: randomUUID() });
    }),
    /Matching account deletion fence required/,
  );
  const blockersBefore = {
    hasAttachedDocuments: true,
    hasPendingReservations: true,
    hasScopedReplayRecords: true,
    hasResidualDocumentReplayReferences: true,
  };
  const blockersAfterScopedCleanup = { ...blockersBefore, hasScopedReplayRecords: false };
  await transaction(async (scope) => {
    assert.deepEqual(await cleanup.inspect(scope, fenced), blockersBefore);
  });
  assert.deepEqual(await replayRows(), beforeCleanup);
  const rollback = new Error('Synthetic upload replay cleanup rollback');
  await assert.rejects(
    transaction(async (scope) => {
      await cleanup(scope, fenced);
      assert.deepEqual(await cleanup.inspect(scope, fenced), blockersAfterScopedCleanup);
      throw rollback;
    }),
    (error) => error === rollback,
  );
  assert.deepEqual(await replayRows(), beforeCleanup);
  await transaction(async (scope) => {
    assert.deepEqual(await cleanup.inspect(scope, fenced), blockersBefore);
    await cleanup(scope, fenced);
    await cleanup(scope, fenced);
    assert.deepEqual(await cleanup.inspect(scope, fenced), blockersAfterScopedCleanup);
  });
  const remaining = await replayRows();
  assert.deepEqual(
    remaining,
    beforeCleanup.filter(
      (row) => (row as { scope: string }).scope === foreign.scopeDigest.toUpperCase(),
    ),
  );
  assert.equal(remaining.length, 1);
  assert.equal(
    (await sql`SELECT id FROM document WHERE id = ${documentId}`.execute(db)).rows.length,
    1,
  );
  assert.equal(
    (await sql`SELECT id FROM document_file WHERE document_id = ${documentId}`.execute(db)).rows
      .length,
    2,
  );
  console.info('UPLOAD_FENCED_REPLAY_CLEANUP_ROLLBACK_PASS');
  await transaction(async (scope) => {
    assert.deepEqual(await cleanup.inspect(scope, fenced), blockersAfterScopedCleanup);
  });
  // A first-upload reservation without a document must independently block cleanup.
  const orphanFirst = await reserveUpload(pool, unrelated, first, 32, 60_000);
  if (orphanFirst.kind !== 'reserved') assert.fail('Expected first-upload-only reservation');
  const unrelatedFence = await prepareDeletionFence(pool, unrelated, async () => true);
  if (!unrelatedFence) assert.fail('Expected separate account fence');
  await withAccountTransaction(pool, { userId: unrelated.userId }, async (scope) => {
    assert.deepEqual(await cleanup.inspect(scope, unrelatedFence), {
      hasAttachedDocuments: false,
      hasPendingReservations: true,
      hasScopedReplayRecords: false,
      hasResidualDocumentReplayReferences: false,
    });
  });
  assert.deepEqual(await replayRows(), remaining);
  console.info('UPLOAD_FENCED_CLEANUP_BLOCKERS_PASS');

  // Read-only inspection must retain expired reservations and distinguish a
  // shared accepted original from one referenced only by this draft.
  const inspect = () =>
    withAccountTransaction(pool, { userId: session.userId }, (scope) =>
      inspectFencedDraftCleanup(scope, fenced, documentId),
    );
  const initialInventory = await inspect();
  if (initialInventory.kind !== 'inspected') assert.fail('Expected fenced draft inventory');
  assert.equal(initialInventory.hasPendingReservation, true);
  assert.equal(initialInventory.hasReplayReference, true);
  assert.deepEqual(initialInventory.shared, [sharedObject]);
  assert.equal(initialInventory.exclusive.length, 1);
  assert.equal(initialInventory.unresolved.length, 0);

  // A VERIFIED label alone cannot establish clean inventory after an interrupted write.
  const [exclusiveId] = initialInventory.exclusive;
  assert.ok(exclusiveId);
  const undoDrift = new Error('Rollback synthetic storage metadata changes');
  for (const change of [
    sql`byte_size = 0`,
    sql`delete_after = UTC_TIMESTAMP(3)`,
    sql`verified_at = NULL`,
    sql`content_type = 'text/plain'`,
  ]) {
    await assert.rejects(
      transaction(async (scope) => {
        await sql`UPDATE storage_object SET ${change} WHERE id = ${exclusiveId}`.execute(scope.db);
        const drift = await inspectFencedDraftCleanup(scope, fenced, documentId);
        assert.deepEqual(drift, { ...initialInventory, exclusive: [], unresolved: [exclusiveId] });
        throw undoDrift;
      }),
      (error) => error === undoDrift,
    );
    assert.deepEqual(await inspect(), initialInventory);
  }
  // MySQL itself rejects a missing digest on a VERIFIED row.
  await assert.rejects(
    transaction(async (scope) => {
      await sql`UPDATE storage_object SET sha256 = NULL WHERE id = ${exclusiveId}`.execute(
        scope.db,
      );
      throw undoDrift;
    }),
    { code: 'ER_CHECK_CONSTRAINT_VIOLATED' },
  );
  assert.deepEqual(await inspect(), initialInventory);
  console.info('BFR02_DRAFT_OBJECT_METADATA_ROLLBACK_PASS');

  const unrelatedDocument = randomUUID();
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES (${otherAccountId},'Synthetic',${otherAccountId + '@example.invalid'},1)`.execute(db);
  await sql`INSERT INTO document
    (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,
     last_meaningful_at,created_at,updated_at,purge_at,retention_config_revision,retention_days)
    SELECT ${unrelatedDocument},${otherAccountId},status,revision,resume_step,purge_generation,
      finalization_generation,last_meaningful_at,created_at,updated_at,purge_at,
      retention_config_revision,retention_days FROM document WHERE id = ${documentId}`.execute(db);
  await sql`INSERT INTO document_file
    (id,document_id,object_id,filename,position,page_count,created_at)
    SELECT ${randomUUID()},${unrelatedDocument},object_id,filename,0,page_count,created_at
      FROM document_file WHERE document_id = ${documentId}
      AND object_id = ${sharedObject} LIMIT 1`.execute(db);
  const activePending = await withAccountTransaction(pool, { userId: session.userId }, (scope) =>
    inspectFencedUploadReservation(scope, fenced, {
      reservationId: pending.reservationId,
      documentId,
    }),
  );
  assert.equal(activePending.kind, 'inspected');
  if (activePending.kind === 'inspected') {
    assert.equal(activePending.expired, false);
    assert.equal(activePending.evidence, 'provider-settlement-required');
  }
  // Fixture-only expiry; still not permission to remove a staged object.
  await sql`UPDATE upload_reservation SET expires_at = UTC_TIMESTAMP(3)
    WHERE owner_id = ${session.userId}`.execute(db);
  const inventory = await inspect();
  if (inventory.kind !== 'inspected') assert.fail('Expected fenced draft inventory');
  assert.deepEqual(inventory.shared, [sharedObject]);
  assert.deepEqual(inventory.exclusive, initialInventory.exclusive);
  assert.equal(inventory.hasPendingReservation, true);
  assert.equal(inventory.hasReplayReference, true);
  assert.equal(
    (
      await sql`SELECT id FROM storage_object WHERE id = ${sharedObject} AND state = 'VERIFIED'`.execute(
        db,
      )
    ).rows.length,
    1,
  );
  assert.deepEqual(
    await withAccountTransaction(pool, { userId: session.userId }, (scope) =>
      inspectFencedDraftCleanup(scope, fenced, unrelatedDocument),
    ),
    { kind: 'unavailable' },
  );
  console.info('UPLOAD_FENCED_DRAFT_REFERENCE_INVENTORY_PASS');
  assert.deepEqual(
    await withAccountTransaction(pool, { userId: session.userId }, (scope) =>
      inspectFencedDraftCleanup(scope, fenced, retainedDocument),
    ),
    { kind: 'unavailable' },
  );
  assert.deepEqual((await retainedRows()).rows, retainedBefore);
  console.info('BFR02_FENCED_RETAINED_SENT_REFERENCE_PASS');

  const inspectReservation = (reservationId: string, targetDocumentId: string | null) =>
    withAccountTransaction(pool, { userId: session.userId }, (scope) =>
      inspectFencedUploadReservation(scope, fenced, {
        reservationId,
        documentId: targetDocumentId,
      }),
    );
  const unstartedEvidence = await inspectReservation(unstarted.reservationId, null);
  assert.deepEqual(unstartedEvidence, {
    kind: 'inspected',
    reservationId: unstarted.reservationId,
    documentId: null,
    identity: unstarted.identity,
    expired: true,
    hasFileReference: false,
    evidence: 'receipt-not-recorded',
  });
  for (const [candidate, targetDocumentId] of [
    [firstPending, null],
    [pending, documentId],
  ] as const) {
    const evidence = await inspectReservation(candidate.reservationId, targetDocumentId);
    assert.deepEqual(evidence, {
      kind: 'inspected',
      reservationId: candidate.reservationId,
      documentId: targetDocumentId,
      identity: candidate.identity,
      expired: true,
      hasFileReference: false,
      evidence: 'provider-settlement-required',
      receipt: inspected.receipt,
    });
  }
  assert.deepEqual(await inspectReservation(pending.reservationId, null), { kind: 'unavailable' });
  assert.deepEqual(await inspectReservation(firstPending.reservationId, unrelatedDocument), {
    kind: 'unavailable',
  });
  assert.deepEqual(await inspectReservation(randomUUID(), null), { kind: 'unavailable' });
  await assert.rejects(
    withAccountTransaction(pool, { userId: session.userId }, (scope) =>
      inspectFencedUploadReservation(
        scope,
        { ...fenced, intentId: randomUUID() },
        {
          reservationId: pending.reservationId,
          documentId,
        },
      ),
    ),
    /Matching account deletion fence required/,
  );
  // A partial pre-PUT receipt must never be interpreted as a missing receipt.
  await sql`UPDATE storage_object SET byte_size = NULL WHERE id = ${firstPending.identity.id}`.execute(
    db,
  );
  const partial = await inspectReservation(firstPending.reservationId, null);
  assert.equal(partial.kind, 'inspected');
  if (partial.kind === 'inspected') assert.equal(partial.evidence, 'inconsistent');
  await sql`UPDATE storage_object SET byte_size = ${inspected.receipt.byteLength}
    WHERE id = ${firstPending.identity.id}`.execute(db);
  // Fixture-only corruption: any file reference blocks settlement classification,
  // even from another account. Preserve both references and the staged receipt.
  await sql`INSERT INTO document_file
    (id,document_id,object_id,filename,position,page_count,created_at)
    VALUES (${randomUUID()},${unrelatedDocument},${pending.identity.id},'synthetic.pdf',1,1,UTC_TIMESTAMP(3))`.execute(
    db,
  );
  const conflicted = await inspectReservation(pending.reservationId, documentId);
  assert.equal(conflicted.kind, 'inspected');
  if (conflicted.kind === 'inspected') {
    assert.equal(conflicted.evidence, 'inconsistent');
    assert.equal(conflicted.hasFileReference, true);
  }
  const durable = await sql`SELECT r.id FROM upload_reservation r JOIN storage_object o
    ON r.object_id = o.id WHERE r.id IN (${unstarted.reservationId},${firstPending.reservationId},${pending.reservationId})
      AND o.state = 'STAGED'`.execute(db);
  assert.equal(durable.rows.length, 3);
  console.info('UPLOAD_FENCED_PENDING_RESERVATION_EVIDENCE_PASS');
  // Keep only synthetic identifiers for the separate restored-schema behavior check.
  if (process.env.BFR_UPLOAD_RESTORE_FIXTURE) {
    const rehearsal = await withAccountTransaction(pool, { userId: session.userId }, (scope) =>
      seedCleanupFixture(scope, fenced, retainedDocument, retainedFile, otherAccountId),
    );
    await writeFile(
      process.env.BFR_UPLOAD_RESTORE_FIXTURE,
      JSON.stringify({
        session,
        input,
        receipt: inspected.receipt,
        fenced,
        unrelatedFence,
        documentId,
        sharedObject,
        fileId: written.file.id,
        pendingId: pending.reservationId,
        firstPendingId: firstPending.reservationId,
        unstartedId: unstarted.reservationId,
        unrelatedDocument,
        themeId,
        retainedDocument,
        retainedFile,
        rehearsal,
      }),
      { mode: 0o600, flag: 'wx', flush: true },
    );
    await rehearseCleanup(
      pool,
      fenced,
      rehearsal,
      sharedObject,
      unrelatedDocument,
      firstPending.identity.id,
    );
    assert.deepEqual((await retainedRows()).rows, retainedBefore);
    console.info('BFR02_SYNTHETIC_GUEST_AND_PROVIDER_PASS');
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
