import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createFileRemovalComposition } from '../../src/app/file-removal-router.js';
import { withAccountAuthority } from '../../src/domains/identity/account-authority.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { reorderDocumentFiles } from '../../src/infrastructure/database/file-order-command.js';
import {
  removeDocumentFile,
  writeFileRemoval,
} from '../../src/infrastructure/database/file-removal-command.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));

async function account(verified = true) {
  const session = { userId: randomUUID(), sessionId: randomUUID() };
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES (${session.userId},'Synthetic',${session.userId + '@example.invalid'},${verified ? 1 : 0})`.execute(
    db,
  );
  await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
    VALUES (${session.sessionId},${session.userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
      UTC_TIMESTAMP(3),${randomUUID()})`.execute(db);
  return session;
}

async function createObject(bytes = 120) {
  const objectId = randomUUID();
  await sql`INSERT INTO storage_object
    (id,object_key,kind,state,byte_size,sha256,content_type,created_at,verified_at)
    VALUES (${objectId},${'v1/original/' + objectId},'ORIGINAL','VERIFIED',${bytes},
      UNHEX(${'cd'.repeat(32)}),'application/pdf',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);
  return objectId;
}

async function attachFile(documentId: string, objectId: string, position: number, pageCount = 1) {
  const fileId = randomUUID();
  await sql`INSERT INTO document_file
    (id,document_id,object_id,filename,position,page_count,created_at)
    VALUES (${fileId},${documentId},${objectId},'synthetic.pdf',${position},${pageCount},
      UTC_TIMESTAMP(3))`.execute(db);
  for (let index = 0; index < pageCount; index += 1) {
    await sql`INSERT INTO document_page
      (id,document_id,file_id,source_page_index,media_x,media_y,media_width,media_height,
        crop_x,crop_y,crop_width,crop_height,rotation,user_unit)
      VALUES (${randomUUID()},${documentId},${fileId},${index},0,0,200,300,0,0,200,300,0,1)`.execute(
      db,
    );
  }
  return fileId;
}

async function createDraft(ownerId: string, objects: readonly string[]) {
  const documentId = randomUUID();
  await sql`INSERT INTO document
    (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,
      last_meaningful_at,created_at,updated_at,retention_config_revision,retention_days,purge_at)
    VALUES (${documentId},${ownerId},'DRAFT',5,1,0,0,UTC_TIMESTAMP(3) - INTERVAL 2 DAY,
      UTC_TIMESTAMP(3) - INTERVAL 2 DAY,UTC_TIMESTAMP(3) - INTERVAL 2 DAY,2,30,
      UTC_TIMESTAMP(3) + INTERVAL 28 DAY)`.execute(db);
  const fileIds: string[] = [];
  for (const [position, objectId] of objects.entries()) {
    fileIds.push(await attachFile(documentId, objectId, position, position === 0 ? 2 : 1));
  }
  return { documentId, fileIds };
}

async function snapshot(documentId: string) {
  const files = await sql<{ id: string; position: number; object_id: string }>`
    SELECT id, position, object_id FROM document_file
    WHERE document_id = ${documentId} ORDER BY position`.execute(db);
  const pages = await sql<{ id: string; file_id: string; source_page_index: number }>`
    SELECT id, file_id, source_page_index FROM document_page
    WHERE document_id = ${documentId} ORDER BY id`.execute(db);
  const document = await sql<{ revision: string; anchored: number }>`SELECT
    CAST(revision AS CHAR) AS revision, updated_at, last_meaningful_at, purge_at,
    purge_at = DATE_ADD(last_meaningful_at, INTERVAL 30 DAY) AS anchored
    FROM document WHERE id = ${documentId}`.execute(db);
  return { files: files.rows, pages: pages.rows, document: document.rows[0] };
}

async function objectState(objectId: string) {
  const rows = await sql<{ state: string; scheduled: number }>`
    SELECT state, delete_after IS NOT NULL AS scheduled
    FROM storage_object WHERE id = ${objectId}`.execute(db);
  return rows.rows[0];
}

try {
  const owner = await account();
  const stranger = await account();
  const unverified = await account(false);

  const uniqueObj = await createObject(120);
  const sharedDocObj = await createObject(150);
  const otherObj = await createObject(180);
  const draft = await createDraft(owner.userId, [uniqueObj, sharedDocObj, otherObj]);
  const strangerDraft = await createDraft(stranger.userId, [sharedDocObj, await createObject(90)]);
  const unverifiedDraft = await createDraft(unverified.userId, [
    await createObject(90),
    await createObject(90),
  ]);
  const before = await snapshot(draft.documentId);

  // Authorization and scope denials leave state untouched.
  assert.deepEqual(
    await removeDocumentFile(pool, stranger, {
      documentId: draft.documentId,
      fileId: draft.fileIds[0]!,
      expectedRevision: '5',
      confirmFieldRemoval: true,
    }),
    { kind: 'denied' },
  );
  assert.deepEqual(
    await removeDocumentFile(pool, unverified, {
      documentId: unverifiedDraft.documentId,
      fileId: unverifiedDraft.fileIds[0]!,
      expectedRevision: '5',
      confirmFieldRemoval: true,
    }),
    { kind: 'denied' },
  );
  assert.deepEqual(
    await removeDocumentFile(
      pool,
      { ...owner, sessionId: randomUUID() },
      {
        documentId: draft.documentId,
        fileId: draft.fileIds[0]!,
        expectedRevision: '5',
        confirmFieldRemoval: true,
      },
    ),
    { kind: 'denied' },
  );
  assert.deepEqual(
    await removeDocumentFile(pool, owner, {
      documentId: draft.documentId,
      fileId: strangerDraft.fileIds[0]!,
      expectedRevision: '5',
      confirmFieldRemoval: true,
    }),
    { kind: 'denied' },
  );
  assert.deepEqual(await snapshot(draft.documentId), before);

  // Rollback restores rows, positions, document revision and storage_object.delete_after.
  const rollbackError = new Error('Synthetic rollback after removal write');
  await assert.rejects(
    withAccountAuthority(pool, { userId: owner.userId, session: owner }, async (scope) => {
      const outcome = await writeFileRemoval(scope, owner, {
        documentId: draft.documentId,
        fileId: draft.fileIds[0]!,
        expectedRevision: '5',
        confirmFieldRemoval: true,
      });
      assert.equal(outcome.kind, 'written');
      throw rollbackError;
    }),
    (error: unknown) => error === rollbackError,
  );
  assert.deepEqual(await snapshot(draft.documentId), before);
  assert.deepEqual(await objectState(uniqueObj), { state: 'VERIFIED', scheduled: 0 });

  // Removing an unreferenced object compacts positions and schedules delete_after while keeping VERIFIED.
  const removedUnique = await removeDocumentFile(pool, owner, {
    documentId: draft.documentId,
    fileId: draft.fileIds[0]!,
    expectedRevision: '5',
    confirmFieldRemoval: true,
  });
  assert.equal(removedUnique.kind, 'written');
  if (removedUnique.kind !== 'written') throw new Error('Expected written outcome');
  assert.equal(removedUnique.revision, '6');
  assert.equal(removedUnique.objectDisposition, 'scheduled-unreferenced');
  assert.deepEqual(await objectState(uniqueObj), { state: 'VERIFIED', scheduled: 1 });
  const afterUnique = await snapshot(draft.documentId);
  assert.deepEqual(
    afterUnique.files.map((row) => [row.id, row.position]),
    [
      [draft.fileIds[1]!, 0],
      [draft.fileIds[2]!, 1],
    ],
  );
  assert.equal(afterUnique.document?.revision, '6');
  assert.equal(afterUnique.document?.anchored, 1);
  assert.equal(afterUnique.pages.length, 2);

  // Stale revision conflict returns currentRevision.
  assert.deepEqual(
    await removeDocumentFile(pool, owner, {
      documentId: draft.documentId,
      fileId: draft.fileIds[1]!,
      expectedRevision: '5',
      confirmFieldRemoval: true,
    }),
    { kind: 'revision-conflict', currentRevision: '6' },
  );

  // Joint concurrent removal vs reorder on the same revision: exactly one winner.
  const joint = await Promise.all([
    removeDocumentFile(pool, owner, {
      documentId: draft.documentId,
      fileId: draft.fileIds[1]!,
      expectedRevision: '6',
      confirmFieldRemoval: true,
    }),
    reorderDocumentFiles(pool, owner, {
      documentId: draft.documentId,
      expectedRevision: '6',
      fileIds: [draft.fileIds[2]!, draft.fileIds[1]!],
    }),
  ]);
  assert.deepEqual(
    joint.map((outcome) => (outcome.kind === 'revision-conflict' ? 'conflict' : 'winner')).sort(),
    ['conflict', 'winner'],
  );
  const afterJoint = await snapshot(draft.documentId);
  assert.equal(afterJoint.document?.revision, '7');
  assert.deepEqual(
    afterJoint.files.map((row) => row.position),
    afterJoint.files.map((_row, index) => index),
  );

  // Removing a file whose object is shared by another document retains the object unscheduled.
  if (afterJoint.files.some((row) => row.id === draft.fileIds[1]!)) {
    const removedShared = await removeDocumentFile(pool, owner, {
      documentId: draft.documentId,
      fileId: draft.fileIds[1]!,
      expectedRevision: '7',
      confirmFieldRemoval: true,
    });
    assert.equal(removedShared.kind, 'written');
    if (removedShared.kind === 'written') {
      assert.equal(removedShared.objectDisposition, 'retained-referenced');
    }
    assert.deepEqual(await objectState(sharedDocObj), { state: 'VERIFIED', scheduled: 0 });
    // Last-file removal is rejected to prevent empty drafts.
    assert.deepEqual(
      await removeDocumentFile(pool, owner, {
        documentId: draft.documentId,
        fileId: draft.fileIds[2]!,
        expectedRevision: '8',
        confirmFieldRemoval: true,
      }),
      { kind: 'invalid-state' },
    );
  } else {
    assert.deepEqual(await objectState(sharedDocObj), { state: 'VERIFIED', scheduled: 0 });
    // Last-file removal is rejected to prevent empty drafts.
    assert.deepEqual(
      await removeDocumentFile(pool, owner, {
        documentId: draft.documentId,
        fileId: draft.fileIds[2]!,
        expectedRevision: '7',
        confirmFieldRemoval: true,
      }),
      { kind: 'invalid-state' },
    );
  }

  // Pending upload_reservation referencing an object also prevents delete_after scheduling.
  const reservedObj = await createObject(200);
  const resOwner = await account();
  const resDraft = await createDraft(resOwner.userId, [reservedObj, await createObject(100)]);
  await sql`INSERT INTO upload_reservation
    (id,owner_id,document_id,object_id,reserved_bytes,state,config_revision,limits_schema_version,
      limits_json,expires_at,created_at,updated_at)
    VALUES (${randomUUID()},${resOwner.userId},${resDraft.documentId},${reservedObj},200,'RESERVED',
      2,1,${JSON.stringify({ maxPdfBytesPerRequest: 25000000, maxPdfFilesPerRequest: 10, maxPdfPagesPerRequest: 50, maxRecipientsPerRequest: 10, maxUploadedMarkBytes: 5000000 })},
      UTC_TIMESTAMP(3) + INTERVAL 1 HOUR,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);
  const removedReservedRef = await removeDocumentFile(pool, resOwner, {
    documentId: resDraft.documentId,
    fileId: resDraft.fileIds[0]!,
    expectedRevision: '5',
    confirmFieldRemoval: true,
  });
  assert.equal(removedReservedRef.kind, 'written');
  if (removedReservedRef.kind === 'written') {
    assert.equal(removedReservedRef.objectDisposition, 'retained-referenced');
  }
  assert.deepEqual(await objectState(reservedObj), { state: 'VERIFIED', scheduled: 0 });

  // Concurrent cross-account removal of two files sharing the same object exercises retry safety.
  const crossObj = await createObject(220);
  const ownerA = await account();
  const ownerB = await account();
  const draftA = await createDraft(ownerA.userId, [crossObj, await createObject(110)]);
  const draftB = await createDraft(ownerB.userId, [crossObj, await createObject(110)]);
  const crossOutcomes = await Promise.all([
    removeDocumentFile(pool, ownerA, {
      documentId: draftA.documentId,
      fileId: draftA.fileIds[0]!,
      expectedRevision: '5',
      confirmFieldRemoval: true,
    }),
    removeDocumentFile(pool, ownerB, {
      documentId: draftB.documentId,
      fileId: draftB.fileIds[0]!,
      expectedRevision: '5',
      confirmFieldRemoval: true,
    }),
  ]);
  assert.deepEqual(
    crossOutcomes.map((outcome) => outcome.kind),
    ['written', 'written'],
  );
  assert.deepEqual(await objectState(crossObj), { state: 'VERIFIED', scheduled: 1 });

  // Deletion fence and invalid lifecycle states deny writes.
  const fenceOwner = await account();
  const fencedDraft = await createDraft(fenceOwner.userId, [
    await createObject(100),
    await createObject(100),
  ]);
  const fencedBefore = await snapshot(fencedDraft.documentId);
  assert.ok(await prepareDeletionFence(pool, fenceOwner, async () => true));
  assert.deepEqual(
    await removeDocumentFile(pool, fenceOwner, {
      documentId: fencedDraft.documentId,
      fileId: fencedDraft.fileIds[0]!,
      expectedRevision: '5',
      confirmFieldRemoval: true,
    }),
    { kind: 'denied' },
  );
  assert.deepEqual(await snapshot(fencedDraft.documentId), fencedBefore);

  const stateOwner = await account();
  const stateDraft = await createDraft(stateOwner.userId, [
    await createObject(100),
    await createObject(100),
  ]);
  await sql`UPDATE document SET status = 'AWAITING', activated_at = UTC_TIMESTAMP(3)
    WHERE id = ${stateDraft.documentId}`.execute(db);
  assert.deepEqual(
    await removeDocumentFile(pool, stateOwner, {
      documentId: stateDraft.documentId,
      fileId: stateDraft.fileIds[0]!,
      expectedRevision: '5',
      confirmFieldRemoval: true,
    }),
    { kind: 'invalid-state' },
  );
  await sql`UPDATE document SET status = 'DRAFT', activated_at = NULL, purge_at = UTC_TIMESTAMP(3)
    WHERE id = ${stateDraft.documentId}`.execute(db);
  assert.deepEqual(
    await removeDocumentFile(pool, stateOwner, {
      documentId: stateDraft.documentId,
      fileId: stateDraft.fileIds[0]!,
      expectedRevision: '5',
      confirmFieldRemoval: true,
    }),
    { kind: 'invalid-state' },
  );
  console.info('WP0403_FILE_REMOVAL_TRANSACTION_PASS');

  // HTTP tests with real Better Auth + account CSRF + drain lifecycle.
  const origin = 'https://mudra.example.invalid';
  const database = pool.promise();
  const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
  const csrf = createAccountCsrf({ database, auth, origin, key: randomBytes(32) });
  let admitted = true;
  const composition = createFileRemovalComposition({
    origin,
    csrf,
    pool,
    peerMode: 'direct',
    async admit() {
      return admitted ? { allowed: true } : { allowed: false, retryAfterSeconds: 30 };
    },
  });
  const server = createApp(
    async () => {},
    undefined,
    undefined,
    undefined,
    composition.router,
  ).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const email = randomUUID() + '@removal.example.invalid';
    const signup = await auth.handler(
      new Request(origin + '/api/auth/sign-up/email', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Synthetic removal',
          email,
          password: 'Synthetic-removal-password-123',
        }),
      }),
    );
    assert.equal(signup.status, 200);
    const cookie = signup.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    const token = await csrf.bootstrap(
      new Request(origin + '/api/auth/get-session', {
        headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
      }),
    );
    assert.ok(token);
    const users = await sql<{ id: string }>`SELECT id FROM \`user\` WHERE email = ${email}`.execute(
      db,
    );
    const userId = users.rows[0]?.id;
    assert.ok(userId);
    const httpObjA = await createObject(140);
    const httpObjB = await createObject(160);
    const httpDraft = await createDraft(userId, [httpObjA, httpObjB]);
    const url = (fileId: string, docId = httpDraft.documentId) =>
      `http://127.0.0.1:${address.port}/api/v1/documents/${docId}/files/${fileId}`;
    const headers = { cookie, origin, 'content-type': 'application/json', 'x-mudra-csrf': token };
    const del = (target: string, body: string, overrides: Record<string, string> = {}) =>
      fetch(target, { method: 'DELETE', headers: { ...headers, ...overrides }, body });
    async function expectError(response: Response, status: number, code: string) {
      assert.equal(response.status, status);
      const value = await response.json();
      assert.equal(value.error.code, code);
      assert.equal(value.error.requestId, response.headers.get('x-request-id'));
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
      assert.equal(response.headers.getSetCookie().length, 0);
      return value.error;
    }

    const body = JSON.stringify({ expectedRevision: '5', confirmFieldRemoval: true });
    await expectError(
      await del(url(httpDraft.fileIds[0]!), body, { cookie: '' }),
      401,
      'AUTHENTICATION_REQUIRED',
    );
    await expectError(
      await del(url(httpDraft.fileIds[0]!), body, { origin: 'https://other.example.invalid' }),
      403,
      'INVALID_ORIGIN',
    );
    await expectError(
      await del(url(httpDraft.fileIds[0]!), body, { 'x-mudra-csrf': 'invalid' }),
      403,
      'CSRF_INVALID',
    );
    await expectError(await del(url(httpDraft.fileIds[0]!), body), 403, 'FORBIDDEN');
    await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${userId}`.execute(db);
    await expectError(await del(url(httpDraft.fileIds[0]!), '{'), 400, 'INVALID_REQUEST');
    await expectError(
      await del(url(httpDraft.fileIds[0]!), body, { 'content-type': 'text/plain' }),
      415,
      'UNSUPPORTED_MEDIA',
    );
    await expectError(
      await del(url(httpDraft.fileIds[0]!), ' '.repeat(4097)),
      413,
      'REQUEST_TOO_LARGE',
    );
    await expectError(
      await del(url(httpDraft.fileIds[0]!) + '?extra=1', body),
      404,
      'RESOURCE_UNAVAILABLE',
    );
    await expectError(
      await del(url(draft.fileIds[0]!, draft.documentId), body),
      404,
      'RESOURCE_UNAVAILABLE',
    );

    admitted = false;
    const limited = await del(url(httpDraft.fileIds[0]!), body);
    assert.equal(limited.headers.get('retry-after'), '30');
    await expectError(limited, 429, 'RATE_LIMIT');
    admitted = true;

    const ok = await del(url(httpDraft.fileIds[0]!), body);
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('cache-control'), 'private, no-store');
    assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(ok.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(ok.headers.getSetCookie().length, 0);
    const payload = await ok.json();
    assert.deepEqual(Object.keys(payload.data).sort(), ['revision', 'updatedAt']);
    assert.equal(payload.data.revision, '6');
    assert.equal(new Date(payload.data.updatedAt).toISOString(), payload.data.updatedAt);
    assert.deepEqual(await objectState(httpObjA), { state: 'VERIFIED', scheduled: 1 });

    const stale = await expectError(
      await del(url(httpDraft.fileIds[1]!), body),
      409,
      'REVISION_CONFLICT',
    );
    assert.equal(stale.currentRevision, '6');
    await expectError(
      await del(
        url(httpDraft.fileIds[1]!),
        JSON.stringify({ expectedRevision: '6', confirmFieldRemoval: true }),
      ),
      409,
      'INVALID_STATE',
    );
    assert.equal(await composition.stopAndDrain(1000), true);
    console.info('WP0403_FILE_REMOVAL_HTTP_PASS');
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
