import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createFileOrderComposition } from '../../src/app/file-order-router.js';
import { withAccountAuthority } from '../../src/domains/identity/account-authority.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import {
  reorderDocumentFiles,
  writeFileOrder,
} from '../../src/infrastructure/database/file-order-command.js';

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

async function fixture(ownerId: string) {
  const documentId = randomUUID();
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  await sql`INSERT INTO document
    (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,
      last_meaningful_at,created_at,updated_at,retention_config_revision,retention_days,purge_at)
    VALUES (${documentId},${ownerId},'DRAFT',5,1,0,0,UTC_TIMESTAMP(3) - INTERVAL 2 DAY,
      UTC_TIMESTAMP(3) - INTERVAL 2 DAY,UTC_TIMESTAMP(3) - INTERVAL 2 DAY,2,30,
      UTC_TIMESTAMP(3) + INTERVAL 28 DAY)`.execute(db);
  for (const [position, id] of ids.entries()) {
    const objectId = randomUUID();
    await sql`INSERT INTO storage_object
      (id,object_key,kind,state,byte_size,sha256,content_type,created_at,verified_at)
      VALUES (${objectId},${'v1/original/' + objectId},'ORIGINAL','VERIFIED',100,
        UNHEX(${'ab'.repeat(32)}),'application/pdf',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);
    await sql`INSERT INTO document_file
      (id,document_id,object_id,filename,position,page_count,created_at)
      VALUES (${id},${documentId},${objectId},'synthetic.pdf',${position},1,UTC_TIMESTAMP(3))`.execute(
      db,
    );
    await sql`INSERT INTO document_page
      (id,document_id,file_id,source_page_index,media_x,media_y,media_width,media_height,
        crop_x,crop_y,crop_width,crop_height,rotation,user_unit)
      VALUES (${randomUUID()},${documentId},${id},0,0,0,200,300,0,0,200,300,0,1)`.execute(db);
  }
  return { documentId, ids };
}

async function snapshot(documentId: string) {
  const files = await sql<{ id: string; position: number; object_id: string }>`SELECT id, position,
    object_id FROM document_file WHERE document_id = ${documentId} ORDER BY position`.execute(db);
  const pages = await sql`SELECT * FROM document_page WHERE document_id = ${documentId}
    ORDER BY id`.execute(db);
  const document = await sql<{ revision: string; anchored: number }>`SELECT
    CAST(revision AS CHAR) AS revision, updated_at, last_meaningful_at, purge_at,
    retention_config_revision, retention_days,
    purge_at = DATE_ADD(last_meaningful_at, INTERVAL 30 DAY) AS anchored
    FROM document WHERE id = ${documentId}`.execute(db);
  return { files: files.rows, pages: pages.rows, document: document.rows[0] };
}

try {
  const owner = await account();
  const stranger = await account();
  const unverified = await account(false);
  const { documentId, ids } = await fixture(owner.userId);
  const other = await fixture(stranger.userId);
  const unverifiedDraft = await fixture(unverified.userId);
  const reversed = [...ids].reverse();
  const command = { documentId, expectedRevision: '5', fileIds: reversed };
  const before = await snapshot(documentId);

  assert.deepEqual(await reorderDocumentFiles(pool, stranger, command), { kind: 'denied' });
  assert.deepEqual(
    await reorderDocumentFiles(pool, unverified, {
      documentId: unverifiedDraft.documentId,
      expectedRevision: '5',
      fileIds: [...unverifiedDraft.ids].reverse(),
    }),
    { kind: 'denied' },
  );
  assert.deepEqual(
    await reorderDocumentFiles(pool, { ...owner, sessionId: randomUUID() }, command),
    { kind: 'denied' },
  );
  for (const fileIds of [
    ids.slice(1),
    [ids[0]!, ids[0]!, ids[2]!],
    [...ids.slice(1), other.ids[0]!],
    ['bad'],
  ]) {
    assert.deepEqual(await reorderDocumentFiles(pool, owner, { ...command, fileIds }), {
      kind: 'invalid-order',
    });
  }
  assert.deepEqual(await snapshot(documentId), before);

  const unchanged = await reorderDocumentFiles(pool, owner, { ...command, fileIds: ids });
  assert.equal(unchanged.kind, 'ordered');
  assert.deepEqual(await snapshot(documentId), before);

  const rollback = new Error('Synthetic rollback after staged and final positions');
  await assert.rejects(
    withAccountAuthority(pool, { userId: owner.userId, session: owner }, async (scope) => {
      assert.equal((await writeFileOrder(scope, owner, command)).kind, 'ordered');
      throw rollback;
    }),
    (error: unknown) => error === rollback,
  );
  assert.deepEqual(await snapshot(documentId), before);

  const result = await reorderDocumentFiles(pool, owner, command);
  assert.equal(result.kind, 'ordered');
  if (result.kind !== 'ordered') throw new Error('Reorder unavailable');
  assert.equal(result.revision, '6');
  assert.deepEqual(result.fileIds, reversed);
  const after = await snapshot(documentId);
  assert.deepEqual(
    after.files.map((file) => file.id),
    reversed,
  );
  assert.deepEqual(
    after.files.map((file) => file.position),
    [0, 1, 2],
  );
  assert.deepEqual(
    after.files.map((file) => file.object_id),
    before.files.map((file) => file.object_id).reverse(),
  );
  assert.deepEqual(after.pages, before.pages);
  assert.equal(after.document?.revision, '6');
  assert.equal(after.document?.anchored, 1);
  assert.deepEqual(await reorderDocumentFiles(pool, owner, command), {
    kind: 'revision-conflict',
    currentRevision: '6',
  });

  const outcomes = await Promise.all([
    reorderDocumentFiles(pool, owner, { ...command, expectedRevision: '6', fileIds: ids }),
    reorderDocumentFiles(pool, owner, {
      ...command,
      expectedRevision: '6',
      fileIds: [ids[1]!, ids[0]!, ids[2]!],
    }),
  ]);
  assert.deepEqual(outcomes.map((outcome) => outcome.kind).sort(), [
    'ordered',
    'revision-conflict',
  ]);
  const winner = outcomes.find((outcome) => outcome.kind === 'ordered');
  const contested = await snapshot(documentId);
  assert.equal(contested.document?.revision, '7');
  assert.deepEqual(contested.pages, before.pages);
  if (!winner || winner.kind !== 'ordered') throw new Error('Missing reorder winner');
  assert.deepEqual(
    contested.files.map((file) => file.id),
    winner.fileIds,
  );

  await sql`UPDATE document SET status = 'AWAITING', activated_at = UTC_TIMESTAMP(3)
    WHERE id = ${documentId}`.execute(db);
  assert.deepEqual(await reorderDocumentFiles(pool, owner, { ...command, expectedRevision: '7' }), {
    kind: 'invalid-state',
  });
  await sql`UPDATE document SET status = 'DRAFT', activated_at = NULL, purge_at = UTC_TIMESTAMP(3)
    WHERE id = ${documentId}`.execute(db);
  assert.deepEqual(await reorderDocumentFiles(pool, owner, { ...command, expectedRevision: '7' }), {
    kind: 'invalid-state',
  });
  await sql`UPDATE document SET purge_at = UTC_TIMESTAMP(3) + INTERVAL 1 DAY,
    purge_started_at = UTC_TIMESTAMP(3) WHERE id = ${documentId}`.execute(db);
  assert.deepEqual(await reorderDocumentFiles(pool, owner, { ...command, expectedRevision: '7' }), {
    kind: 'invalid-state',
  });

  const fenceOwner = await account();
  const fencedDraft = await fixture(fenceOwner.userId);
  const fencedBefore = await snapshot(fencedDraft.documentId);
  assert.ok(await prepareDeletionFence(pool, fenceOwner, async () => true));
  assert.deepEqual(
    await reorderDocumentFiles(pool, fenceOwner, {
      documentId: fencedDraft.documentId,
      expectedRevision: '5',
      fileIds: [...fencedDraft.ids].reverse(),
    }),
    { kind: 'denied' },
  );
  assert.deepEqual(await snapshot(fencedDraft.documentId), fencedBefore);
  console.info('BE_A1_FILE_ORDER_TRANSACTION_PASS');

  const origin = 'https://mudra.example.invalid';
  const database = pool.promise();
  const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
  const csrf = createAccountCsrf({ database, auth, origin, key: randomBytes(32) });
  let admitted = true;
  const composition = createFileOrderComposition({
    origin,
    csrf,
    pool,
    peerMode: 'direct',
    // Synthetic controlled admission only; no production quota is inferred.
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
    const email = randomUUID() + '@reorder.example.invalid';
    const signup = await auth.handler(
      new Request(origin + '/api/auth/sign-up/email', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Synthetic reorder',
          email,
          password: 'Synthetic-reorder-password-123',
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
    const draft = await fixture(userId);
    const url =
      'http://127.0.0.1:' + address.port + '/api/v1/documents/' + draft.documentId + '/files/order';
    const input = { expectedRevision: '5', fileIds: [...draft.ids].reverse() };
    const headers = { cookie, origin, 'content-type': 'application/json', 'x-mudra-csrf': token };
    const put = (body: string, overrides: Record<string, string> = {}, target = url) =>
      fetch(target, { method: 'PUT', headers: { ...headers, ...overrides }, body });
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
    const body = JSON.stringify(input);
    await expectError(await put(body, { cookie: '' }), 401, 'AUTHENTICATION_REQUIRED');
    await expectError(
      await put(body, { origin: 'https://other.example.invalid' }),
      403,
      'INVALID_ORIGIN',
    );
    await expectError(await put(body, { 'x-mudra-csrf': 'invalid' }), 403, 'CSRF_INVALID');
    await expectError(await put(body), 403, 'FORBIDDEN');
    await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${userId}`.execute(db);
    await expectError(await put('{'), 400, 'INVALID_REQUEST');
    await expectError(await put(body, {}, url + '?extra=1'), 404, 'RESOURCE_UNAVAILABLE');
    await expectError(await put(body, { 'content-type': 'text/plain' }), 415, 'UNSUPPORTED_MEDIA');
    await expectError(await put(' '.repeat(4097)), 413, 'REQUEST_TOO_LARGE');
    await expectError(await put(JSON.stringify({ ...input, extra: true })), 400, 'INVALID_REQUEST');
    await expectError(
      await put(body, {}, url.replace(draft.documentId, documentId)),
      404,
      'RESOURCE_UNAVAILABLE',
    );
    await expectError(
      await put(JSON.stringify({ ...input, fileIds: [draft.ids[0], draft.ids[0], draft.ids[2]] })),
      422,
      'VALIDATION_FAILED',
    );
    admitted = false;
    const limited = await put(body);
    assert.equal(limited.headers.get('retry-after'), '30');
    await expectError(limited, 429, 'RATE_LIMIT');
    admitted = true;
    const beforeHttp = await snapshot(draft.documentId);
    const response = await put(body);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(response.headers.getSetCookie().length, 0);
    const payload = await response.json();
    assert.deepEqual(Object.keys(payload.data).sort(), ['fileIds', 'revision', 'updatedAt']);
    assert.equal(payload.data.revision, '6');
    assert.deepEqual(payload.data.fileIds, input.fileIds);
    assert.equal(new Date(payload.data.updatedAt).toISOString(), payload.data.updatedAt);
    const afterHttp = await snapshot(draft.documentId);
    assert.deepEqual(afterHttp.pages, beforeHttp.pages);
    assert.deepEqual(
      afterHttp.files.map((file) => file.id),
      input.fileIds,
    );
    const stale = await expectError(await put(body), 409, 'REVISION_CONFLICT');
    assert.equal(stale.currentRevision, '6');
    const noop = await put(JSON.stringify({ ...input, expectedRevision: '6' }));
    assert.equal(noop.status, 200);
    assert.deepEqual(await noop.json(), payload);
    assert.deepEqual(await snapshot(draft.documentId), afterHttp);
    assert.equal(await composition.stopAndDrain(1000), true);
    console.info('BE_A1_FILE_ORDER_HTTP_PASS');
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
