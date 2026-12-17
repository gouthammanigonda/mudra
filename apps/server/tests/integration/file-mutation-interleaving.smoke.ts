import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { withAccountAuthority } from '../../src/domains/identity/account-authority.js';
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

import { reorderDocumentFiles, writeFileOrder } from '../../src/infrastructure/database/file-order-command.js';

try {
  for (const first of ['removal', 'reorder'] as const) {
    const owner = await account();
    const draft = await fixture(owner);
    const [a, b, c] = draft.files;
    assert.ok(a && b && c);
    const removal = {
      documentId: draft.documentId,
      fileId: b.fileId,
      expectedRevision: '5',
      confirmFieldRemoval: false,
    };
    const order = {
      documentId: draft.documentId,
      expectedRevision: '5',
      fileIds: [c.fileId, b.fileId, a.fileId],
    };
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const held = withAccountAuthority(pool, { userId: owner.userId, session: owner }, async (scope) => {
      const outcome = first === 'removal'
        ? await writeFileRemovalRehearsal(scope, owner, removal)
        : await writeFileOrder(scope, owner, order);
      assert.equal(outcome.kind, first === 'removal' ? 'written' : 'ordered');
      entered.resolve();
      await release.promise;
      return outcome;
    });
    let competing;
    try {
      await Promise.race([entered.promise, held.then(() => assert.fail('Expected held transaction'))]);
      competing = first === 'removal'
        ? reorderDocumentFiles(pool, owner, order)
        : rehearseFileRemoval(pool, owner, removal);
    } finally {
      release.resolve();
    }
    const committed = await held;
    assert.equal(committed.kind, 'authorized');
    assert.deepEqual(await competing, { kind: 'revision-conflict', currentRevision: '6' });

    const retry = first === 'removal'
      ? await reorderDocumentFiles(pool, owner, { ...order, expectedRevision: '6', fileIds: [c.fileId, a.fileId] })
      : await rehearseFileRemoval(pool, owner, { ...removal, expectedRevision: '6' });
    assert.equal(retry.kind, first === 'removal' ? 'ordered' : 'written');
    const rows = await sql<{ fileId: string; pageId: string; objectId: string; position: number; pageCount: number; bytes: string }>`
      SELECT f.id AS fileId,p.id AS pageId,f.object_id AS objectId,f.position,
        f.page_count AS pageCount,CAST(o.byte_size AS CHAR) AS bytes
      FROM document_file f JOIN document_page p ON p.document_id = f.document_id AND p.file_id = f.id
      JOIN storage_object o ON o.id = f.object_id
      WHERE f.document_id = ${draft.documentId} ORDER BY f.position`.execute(db);
    assert.deepEqual(rows.rows, [c,a].map((file,position) => ({
      ...file, objectId: draft.objectId, position, pageCount: 1, bytes: '32',
    })));
    const pin = await sql<{ revision: string; anchored: number }>`
      SELECT CAST(revision AS CHAR) AS revision,
      purge_at = DATE_ADD(last_meaningful_at, INTERVAL 30 DAY) AS anchored
      FROM document WHERE id = ${draft.documentId}`.execute(db);
    assert.deepEqual(pin.rows, [{ revision: '7', anchored: 1 }]);
    const object = await sql<{ state: string; delete_after: unknown }>`
      SELECT state,delete_after FROM storage_object WHERE id = ${draft.objectId}`.execute(db);
    assert.deepEqual(object.rows, [{ state: 'VERIFIED', delete_after: null }]);
    console.info('BE_A1_A2_INTERLEAVING_PASS', first);
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
