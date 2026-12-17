import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { withAccountAuthority } from '../../src/domains/identity/account-authority.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import {
  rehearseFileRemoval,
  writeFileRemovalRehearsal,
} from '../../src/infrastructure/database/file-removal-rehearsal.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');

const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));

async function account() {
  const userId = randomUUID();
  const sessionId = randomUUID();
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES (${userId},'Synthetic',${userId + '@example.invalid'},1)`.execute(db);
  await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
    VALUES (${sessionId},${userId},UTC_TIMESTAMP(3) + INTERVAL 1 DAY,UTC_TIMESTAMP(3),${randomUUID()})`.execute(
    db,
  );
  return { userId, sessionId };
}

async function fixture(owner: Awaited<ReturnType<typeof account>>, count = 3) {
  const documentId = randomUUID();
  await sql`INSERT INTO document (id,owner_id,status,revision,resume_step,purge_generation,
    finalization_generation,last_meaningful_at,created_at,updated_at,
    retention_config_revision,retention_days,purge_at)
    VALUES (${documentId},${owner.userId},'DRAFT',5,1,0,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),
      UTC_TIMESTAMP(3),1,30,UTC_TIMESTAMP(3) + INTERVAL 30 DAY)`.execute(db);
  // All file associations deliberately share the same immutable object.
  const objectId = randomUUID();
  await sql`INSERT INTO storage_object (id,object_key,kind,state,byte_size,sha256,created_at)
    VALUES (${objectId},${objectId},'ORIGINAL','VERIFIED',32,UNHEX(REPEAT('00',32)),UTC_TIMESTAMP(3))`.execute(
    db,
  );
  const files = [];
  for (let position = 0; position < count; position++) {
    const fileId = randomUUID();
    const pageId = randomUUID();
    await sql`INSERT INTO document_file (id,document_id,object_id,filename,position,page_count,created_at)
      VALUES (${fileId},${documentId},${objectId},'synthetic.pdf',${position},1,UTC_TIMESTAMP(3))`.execute(
      db,
    );
    await sql`INSERT INTO document_page (id,document_id,file_id,source_page_index,
      media_x,media_y,media_width,media_height,crop_x,crop_y,crop_width,crop_height,rotation,user_unit)
      VALUES (${pageId},${documentId},${fileId},0,0,0,100,100,0,0,100,100,0,1)`.execute(db);
    files.push({ fileId, pageId });
  }
  return { documentId, objectId, files };
}

try {
  const owner = await account();
  const stranger = await account();
  const draft = await fixture(owner);
  const unrelated = await fixture(owner, 1);
  const [first, middle, last] = draft.files;
  assert.ok(first && middle && last && unrelated.files[0]);
  const input = {
    documentId: draft.documentId,
    fileId: middle.fileId,
    expectedRevision: '5',
    confirmFieldRemoval: false,
  };
  assert.deepEqual(await rehearseFileRemoval(pool, stranger, input), { kind: 'denied' });
  assert.deepEqual(
    await rehearseFileRemoval(pool, owner, { ...input, fileId: unrelated.files[0].fileId }),
    { kind: 'denied' },
  );
  assert.deepEqual(await rehearseFileRemoval(pool, owner, { ...input, expectedRevision: '4' }), {
    kind: 'revision-conflict',
    currentRevision: '5',
  });
  const result = await rehearseFileRemoval(pool, owner, input);
  assert.equal(result.kind, 'written');
  if (result.kind !== 'written') throw new Error('Removal unavailable');
  assert.equal(result.revision, '6');
  const remaining = await sql<{ fileId: string; pageId: string; position: number }>`
    SELECT f.id AS fileId,p.id AS pageId,f.position FROM document_file f
    JOIN document_page p ON p.document_id = f.document_id AND p.file_id = f.id
    WHERE f.document_id = ${draft.documentId} ORDER BY f.position`.execute(db);
  assert.deepEqual(remaining.rows, [
    { ...first, position: 0 },
    { ...last, position: 1 },
  ]);
  const object = await sql<{ state: string; delete_after: unknown }>`
    SELECT state,delete_after FROM storage_object WHERE id = ${draft.objectId}`.execute(db);
  assert.deepEqual(object.rows, [{ state: 'VERIFIED', delete_after: null }]);
  const pin = await sql<{ revision: string; anchored: number }>`
    SELECT CAST(revision AS CHAR) AS revision,
      purge_at = DATE_ADD(last_meaningful_at, INTERVAL 30 DAY) AS anchored
    FROM document WHERE id = ${draft.documentId}`.execute(db);
  assert.deepEqual(pin.rows, [{ revision: '6', anchored: 1 }]);
  assert.deepEqual(await rehearseFileRemoval(pool, owner, input), { kind: 'denied' });
  assert.deepEqual(await rehearseFileRemoval(pool, owner, { ...input, fileId: first.fileId }), {
    kind: 'revision-conflict',
    currentRevision: '6',
  });

  const rollbackDraft = await fixture(owner);
  const rollbackInput = {
    ...input,
    documentId: rollbackDraft.documentId,
    fileId: rollbackDraft.files[1]!.fileId,
  };
  const snapshot = async () => {
    const document = await sql`SELECT revision,updated_at,last_meaningful_at,purge_at
      FROM document WHERE id = ${rollbackDraft.documentId}`.execute(db);
    const files = await sql`SELECT id,position,page_count,object_id
      FROM document_file WHERE document_id = ${rollbackDraft.documentId}
      ORDER BY position`.execute(db);
    const pages = await sql`SELECT id,file_id,source_page_index
      FROM document_page WHERE document_id = ${rollbackDraft.documentId}
      ORDER BY id`.execute(db);
    const objects = await sql`SELECT id,state,delete_after FROM storage_object
      WHERE id = ${rollbackDraft.objectId}`.execute(db);
    return { document: document.rows, files: files.rows, pages: pages.rows, objects: objects.rows };
  };
  const beforeRollback = await snapshot();
  const rollbackError = new Error('Synthetic failure after removal and revision write');
  await assert.rejects(
    withAccountAuthority(pool, { userId: owner.userId, session: owner }, async (scope) => {
      assert.equal((await writeFileRemovalRehearsal(scope, owner, rollbackInput)).kind, 'written');
      throw rollbackError;
    }),
    (error: unknown) => error === rollbackError,
  );
  assert.deepEqual(await snapshot(), beforeRollback);
  assert.equal((await rehearseFileRemoval(pool, owner, rollbackInput)).kind, 'written');

  assert.deepEqual(
    await rehearseFileRemoval(pool, owner, {
      ...input,
      documentId: unrelated.documentId,
      fileId: unrelated.files[0].fileId,
    }),
    { kind: 'dependency-unavailable' },
  );

  // Two different removals from the same revision must not both succeed.
  const race = await fixture(owner);
  const outcomes = await Promise.all(
    race.files
      .slice(0, 2)
      .map(({ fileId }) =>
        rehearseFileRemoval(pool, owner, { ...input, documentId: race.documentId, fileId }),
      ),
  );
  assert.deepEqual(outcomes.map(({ kind }) => kind).sort(), ['revision-conflict', 'written']);
  const count = await sql<{ count: string }>`SELECT CAST(COUNT(*) AS CHAR) AS count
    FROM document_file WHERE document_id = ${race.documentId}`.execute(db);
  assert.equal(count.rows[0]?.count, '2');

  await sql`UPDATE document SET purge_started_at = UTC_TIMESTAMP(3)
    WHERE id = ${draft.documentId}`.execute(db);
  assert.deepEqual(
    await rehearseFileRemoval(pool, owner, {
      ...input,
      fileId: first.fileId,
      expectedRevision: '6',
    }),
    { kind: 'invalid-state' },
  );
  const fence = await prepareDeletionFence(pool, owner, async () => true);
  assert.equal(fence.kind, 'account-deletion');
  assert.deepEqual(
    await rehearseFileRemoval(pool, owner, {
      ...input,
      documentId: race.documentId,
      fileId: race.files[2]!.fileId,
      expectedRevision: '6',
    }),
    { kind: 'denied' },
  );
  console.info('BE_A2_FIELD_FREE_REMOVAL_PASS');
} finally {
  await pool.promise().end();
  await db.destroy();
}
