import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { readOwnedDraftPersistence } from '../../src/infrastructure/database/document-draft-repository.js';
import type { RuntimeConfigDb } from '../../src/infrastructure/database/runtime-config-repository.js';

// Called only by the guarded disposable document-persistence smoke.
export async function verifyDraftRepository(db: RuntimeConfigDb) {
  const owner = 'DraftOwner_fixture';
  const other = 'OtherOwner_fixture';
  const document = randomUUID();
  const first = randomUUID();
  const second = randomUUID();
  const object = randomUUID();
  const firstPage = randomUUID();
  const secondPage = randomUUID();
  const thirdPage = randomUUID();
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified) VALUES
    (${owner},'Synthetic owner','draft-owner@example.invalid',1),
    (${other},'Synthetic other','draft-other@example.invalid',1)`.execute(db);
  await sql`INSERT INTO document
    (id,owner_id,title,status,revision,resume_step,purge_generation,finalization_generation,last_meaningful_at,created_at,updated_at)
    VALUES (${document},${owner},'Draft','DRAFT',9007199254740993,2,0,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);
  await sql`INSERT INTO storage_object (id,object_key,kind,state,byte_size,sha256,created_at)
    VALUES (${object},'fixture/private-draft-object','ORIGINAL','VERIFIED',1024,UNHEX(REPEAT('ab',32)),UTC_TIMESTAMP(3))`.execute(db);
  // Deliberately insert the files and pages in reverse order.
  await sql`INSERT INTO document_file (id,document_id,object_id,filename,position,page_count,created_at)
    VALUES (${second},${document},${object},'second.pdf',1,1,UTC_TIMESTAMP(3)),
    (${first},${document},${object},'first.pdf',0,2,UTC_TIMESTAMP(3))`.execute(db);
  for (const [page, file, index] of [[thirdPage, second, 0], [secondPage, first, 1], [firstPage, first, 0]] as const) {
    await sql`INSERT INTO document_page
      (id,document_id,file_id,source_page_index,media_x,media_y,media_width,media_height,crop_x,crop_y,crop_width,crop_height,rotation,user_unit)
      VALUES (${page},${document},${file},${index},-10.123456,-20,612,792,-10,-20,600,780,90,1)`.execute(db);
  }
  const read = () => readOwnedDraftPersistence(db, owner, document);
  const result = await read();
  assert.ok(result);
  assert.equal(result.id, document);
  assert.equal(result.revision, '9007199254740993');
  assert.equal(result.resumeStep, 2);
  assert.deepEqual(result.files.map((f) => f.id), [first, second]);
  assert.deepEqual(result.files[0]?.pages.map((p) => p.id), [firstPage, secondPage]);
  assert.deepEqual(result.files[1]?.pages.map((p) => p.id), [thirdPage]);
  assert.equal(result.files[0]?.pages[0]?.mediaX, '-10.123456');
  assert.equal(result.files[0]?.pages[0]?.userUnit, '1.000000');
  assert.equal(result.files[0]?.pages[0]?.rotation, 90);
  assert.ok(!JSON.stringify(result).includes('fixture/private-draft-object'));
  assert.ok(!JSON.stringify(result).includes('sha256'));
  assert.equal(await readOwnedDraftPersistence(db, other, document), null);
  assert.equal(await readOwnedDraftPersistence(db, owner.toLowerCase(), document), null);
  assert.equal(await readOwnedDraftPersistence(db, owner, randomUUID()), null);
  assert.equal(await readOwnedDraftPersistence(db, owner, 'invalid'), null);

  await sql`UPDATE \`user\` SET emailVerified = 0 WHERE id = ${owner}`.execute(db);
  assert.equal(await read(), null);
  await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${owner}`.execute(db);
  await sql`UPDATE document SET last_meaningful_at = UTC_TIMESTAMP(3) - INTERVAL 30 DAY WHERE id = ${document}`.execute(db);
  assert.equal(await read(), null);
  await sql`UPDATE document SET last_meaningful_at = UTC_TIMESTAMP(3), purge_at = UTC_TIMESTAMP(3) WHERE id = ${document}`.execute(db);
  assert.equal(await read(), null);
  await sql`UPDATE document SET purge_at = NULL, purge_started_at = UTC_TIMESTAMP(3) WHERE id = ${document}`.execute(db);
  assert.equal(await read(), null);
  await sql`UPDATE document SET purge_started_at = NULL WHERE id = ${document}`.execute(db);

  await sql`UPDATE document_file SET position = 3 WHERE id = ${second}`.execute(db);
  await assert.rejects(read(), /Invalid stored draft file or page order/);
  await sql`UPDATE document_file SET position = 1, page_count = 2 WHERE id = ${second}`.execute(db);
  await assert.rejects(read(), /Invalid stored draft file or page order/);
  await sql`UPDATE document_file SET page_count = 1 WHERE id = ${second}`.execute(db);
  await sql`UPDATE document_page SET source_page_index = 2 WHERE id = ${secondPage}`.execute(db);
  await assert.rejects(read(), /Invalid stored draft file or page order/);
  await sql`UPDATE document_page SET source_page_index = 1 WHERE id = ${secondPage}`.execute(db);
  for (let position = 2; position < 11; position++) {
    await sql`INSERT INTO document_file (id,document_id,object_id,filename,position,page_count,created_at)
      VALUES (${randomUUID()},${document},${object},'extra.pdf',${position},1,UTC_TIMESTAMP(3))`.execute(db);
  }
  await assert.rejects(read());
  await sql`DELETE FROM document_file WHERE document_id = ${document} AND position >= 2`.execute(db);
  assert.deepEqual(await read(), result);

  await sql`UPDATE document SET status = 'AWAITING', activated_at = UTC_TIMESTAMP(3) WHERE id = ${document}`.execute(db);
  assert.equal(await read(), null);
  await sql`UPDATE document SET owner_id = NULL WHERE id = ${document}`.execute(db);
  await sql`DELETE FROM \`user\` WHERE id = ${owner}`.execute(db);
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES ('NewOwner_fixture','Synthetic new','draft-owner@example.invalid',1)`.execute(db);
  assert.equal(await read(), null);
  assert.equal(await readOwnedDraftPersistence(db, 'NewOwner_fixture', document), null);
  console.info('DOCUMENT_DRAFT_REPOSITORY_PASS');
}
