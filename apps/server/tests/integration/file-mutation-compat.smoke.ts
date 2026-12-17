import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { withAccountAuthority } from '../../src/domains/identity/account-authority.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import {
  reorderDocumentFiles,
  writeFileOrder,
} from '../../src/infrastructure/database/file-order-command.js';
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
    VALUES (${documentId},${ownerId},'DRAFT',5,1,0,0,
      UTC_TIMESTAMP(3) - INTERVAL 1 DAY,UTC_TIMESTAMP(3) - INTERVAL 1 DAY,
      UTC_TIMESTAMP(3) - INTERVAL 1 DAY,1,30,UTC_TIMESTAMP(3) + INTERVAL 29 DAY)`.execute(db);
  for (const [position, id] of ids.entries()) {
    const object = randomUUID();
    await sql`INSERT INTO storage_object (id,object_key,kind,state,byte_size,sha256,created_at)
      VALUES (${object},${object},'ORIGINAL','VERIFIED',32,UNHEX(REPEAT('ab',32)),UTC_TIMESTAMP(3))`.execute(
      db,
    );
    await sql`INSERT INTO document_file
      (id,document_id,object_id,filename,position,page_count,created_at)
      VALUES (${id},${documentId},${object},'synthetic.pdf',${position},1,UTC_TIMESTAMP(3))`.execute(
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
  for (const first of ['reorder', 'remove'] as const) {
    const owner = await account();
    const { documentId, ids } = await fixture(owner.userId);
    const before = await snapshot(documentId);
    const order = { documentId, expectedRevision: '5', fileIds: [...ids].reverse() };
    const remove = {
      documentId,
      expectedRevision: '5',
      fileId: ids[0]!,
      confirmFieldRemoval: false,
    };
    const entered = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const holding = withAccountAuthority(
      pool,
      { userId: owner.userId, session: owner },
      async (scope) => {
        const result =
          first === 'reorder'
            ? await writeFileOrder(scope, owner, order)
            : await writeFileRemovalRehearsal(scope, owner, remove);
        assert.equal(result.kind, first === 'reorder' ? 'ordered' : 'written');
        entered.resolve();
        await resume.promise;
        return result;
      },
    );
    await Promise.race([
      entered.promise,
      holding.then(() => assert.fail('Expected held transaction')),
    ]);
    const competing =
      first === 'reorder'
        ? rehearseFileRemoval(pool, owner, remove)
        : reorderDocumentFiles(pool, owner, order);
    resume.resolve();
    const [winner, loser] = await Promise.all([holding, competing]);
    assert.equal(winner.kind, 'authorized');
    assert.deepEqual(loser, { kind: 'revision-conflict', currentRevision: '6' });
    const committed = await snapshot(documentId);
    assert.equal(committed.document?.revision, '6');

    if (first === 'reorder') {
      assert.deepEqual(committed.pages, before.pages);
      assert.deepEqual(
        committed.files.map((file) => file.id),
        order.fileIds,
      );
      const retry = await rehearseFileRemoval(pool, owner, {
        ...remove,
        expectedRevision: '6',
      });
      assert.equal(retry.kind, 'written');
    } else {
      assert.deepEqual(
        committed.files.map((file) => file.id),
        ids.slice(1),
      );
      const retry = await reorderDocumentFiles(pool, owner, {
        ...order,
        expectedRevision: '6',
        fileIds: order.fileIds.filter((id) => id !== remove.fileId),
      });
      assert.equal(retry.kind, 'ordered');
    }
    const final = await snapshot(documentId);
    assert.equal(final.document?.revision, '7');
    assert.deepEqual(
      final.files.map((file) => file.id),
      order.fileIds.filter((id) => id !== remove.fileId),
    );
    assert.deepEqual(
      final.files.map((file) => file.position),
      [0, 1],
    );
    assert.deepEqual(
      final.files.map((file) => file.object_id).sort(),
      before.files
        .filter((file) => file.id !== remove.fileId)
        .map((file) => file.object_id)
        .sort(),
    );
    assert.deepEqual(
      final.pages,
      before.pages.filter((page) => (page as { file_id: string }).file_id !== remove.fileId),
    );
    assert.equal(final.document?.anchored, 1);
    console.info('BE_A1_A2_COMMIT_ORDER_PASS', first);
  }
} finally {
  await pool.promise().end();
  await db.destroy();
}
