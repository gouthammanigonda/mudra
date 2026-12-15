import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadConfig } from '../../src/app/config.js';
import { createDatabase } from '../../src/infrastructure/database/database.js';
import { migrateDatabase } from '../../src/infrastructure/database/migrations.js';
import { runtimeConfigMigrations } from '../../src/infrastructure/database/runtime-config-migrations.js';
import { documentRehearsalMigrations } from '../../src/infrastructure/database/document-migrations.js';
import { readReservationSnapshot } from '../../src/infrastructure/database/document-reservation-snapshot.js';
import { seedLimits } from '../../src/domains/runtime-config/limits.js';
import { verifyDraftRepository } from './document-draft-repository.fixture.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
assert.ok(['mudra_doc_fresh_test', 'mudra_doc_upgrade_test'].includes(config.DB_NAME));
const db = createDatabase(config);
const owner = randomUUID();
const sent = randomUUID();
const draft = randomUUID();
const object = randomUUID();
const pendingObject = randomUUID();
const reservation = randomUUID();
const file = randomUUID();
const page = randomUUID();

async function insertOwner() {
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES (${owner},'Synthetic', 'document-fixture@example.invalid',1)`.execute(db);
}

try {
  const upgrade = config.DB_NAME === 'mudra_doc_upgrade_test';
  if (upgrade) {
    assert.equal((await migrateDatabase(db, runtimeConfigMigrations)).length, 9);
    await insertOwner();
  }
  assert.equal((await migrateDatabase(db, documentRehearsalMigrations)).length, upgrade ? 5 : 14);
  assert.equal((await migrateDatabase(db, documentRehearsalMigrations)).length, 0);
  await assert.rejects(migrateDatabase(db, runtimeConfigMigrations));
  await assert.rejects(migrateDatabase(db));
  if (!upgrade) await insertOwner();
  const ownerType = await sql<{
    table_name: string;
    column_type: string;
    collation_name: string;
    is_nullable: string;
  }>`SELECT TABLE_NAME AS table_name,
    COLUMN_TYPE AS column_type, COLLATION_NAME AS collation_name, IS_NULLABLE AS is_nullable
    FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
    AND ((TABLE_NAME = 'user' AND COLUMN_NAME = 'id')
      OR (TABLE_NAME IN ('document','upload_reservation') AND COLUMN_NAME = 'owner_id'))`.execute(
    db,
  );
  assert.equal(ownerType.rows.length, 3);
  for (const row of ownerType.rows) {
    assert.equal(row.column_type, 'varchar(36)');
    assert.equal(row.collation_name, 'utf8mb4_0900_ai_ci');
    assert.equal(row.is_nullable, row.table_name === 'document' ? 'YES' : 'NO');
  }

  await sql`INSERT INTO document
    (id,owner_id,title,status,revision,resume_step,activated_at,purge_generation,finalization_generation,last_meaningful_at,created_at,updated_at)
    VALUES
    (${sent},${owner},'Synthetic sent','AWAITING',1,4,UTC_TIMESTAMP(3),0,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3)),
    (${draft},${owner},NULL,'DRAFT',0,1,NULL,0,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
    db,
  );
  await sql`INSERT INTO storage_object (id,object_key,kind,state,byte_size,sha256,created_at)
    VALUES (${object},${'fixture/' + object},'ORIGINAL','VERIFIED',1024,UNHEX(REPEAT('ab',32)),UTC_TIMESTAMP(3)),
    (${pendingObject},${'fixture/' + pendingObject},'ORIGINAL','STAGED',NULL,NULL,UTC_TIMESTAMP(3))`.execute(
    db,
  );
  await sql`INSERT INTO document_file (id,document_id,object_id,filename,position,page_count,created_at)
    VALUES (${file},${sent},${object},'synthetic.pdf',0,1,UTC_TIMESTAMP(3))`.execute(db);
  await sql`INSERT INTO document_page (id,document_id,file_id,source_page_index,
    media_x,media_y,media_width,media_height,crop_x,crop_y,crop_width,crop_height,rotation,user_unit)
    VALUES (${page},${sent},${file},0,-10,-20,612,792,-10,-20,600,780,90,1)`.execute(db);
  await assert.rejects(
    sql`UPDATE document_page SET document_id = ${draft} WHERE id = ${page}`.execute(db),
  );
  await assert.rejects(sql`UPDATE document_page SET rotation = 45 WHERE id = ${page}`.execute(db));
  await assert.rejects(
    sql`UPDATE document_file SET page_count = 51 WHERE id = ${file}`.execute(db),
  );

  // Test-only pinned lower quota demonstrates independence from current seed policy.
  const pinned = { ...seedLimits, maxPdfFilesPerRequest: 9 };
  await sql`INSERT INTO upload_reservation (id,owner_id,document_id,object_id,reserved_bytes,state,
    config_revision,limits_schema_version,limits_json,expires_at,created_at,updated_at)
    VALUES (${reservation},${owner},NULL,${pendingObject},1024,'RESERVED',1,1,${JSON.stringify(pinned)},
    UTC_TIMESTAMP(3) + INTERVAL 1 MINUTE,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);
  assert.deepEqual(await readReservationSnapshot(db, reservation), {
    revision: '1',
    limits: pinned,
  });
  await assert.rejects(
    sql`UPDATE upload_reservation SET config_revision = 0 WHERE id = ${reservation}`.execute(db),
  );
  await assert.rejects(
    sql`UPDATE upload_reservation SET limits_json = '[]' WHERE id = ${reservation}`.execute(db),
  );
  await sql`UPDATE upload_reservation SET limits_schema_version = 2 WHERE id = ${reservation}`.execute(
    db,
  );
  await assert.rejects(readReservationSnapshot(db, reservation));
  await sql`UPDATE upload_reservation SET limits_schema_version = 1, limits_json = '{}' WHERE id = ${reservation}`.execute(
    db,
  );
  await assert.rejects(readReservationSnapshot(db, reservation));
  await sql`UPDATE upload_reservation SET limits_json = ${JSON.stringify({ ...pinned, extra: 'x'.repeat(1100) })} WHERE id = ${reservation}`.execute(
    db,
  );
  await assert.rejects(readReservationSnapshot(db, reservation));
  await sql`UPDATE upload_reservation SET limits_json = ${JSON.stringify(pinned)} WHERE id = ${reservation}`.execute(
    db,
  );
  // Simulated pruned history: no foreign key or lookup to historical policy.
  await sql`UPDATE upload_reservation SET config_revision = 18446744073709551615 WHERE id = ${reservation}`.execute(
    db,
  );
  assert.deepEqual(await readReservationSnapshot(db, reservation), {
    revision: '18446744073709551615',
    limits: pinned,
  });
  await assert.rejects(readReservationSnapshot(db, randomUUID()));

  // SQL-level reference safety only; this is not the account-deletion service.
  await assert.rejects(sql`DELETE FROM \`user\` WHERE id = ${owner}`.execute(db));
  await assert.rejects(sql`DELETE FROM storage_object WHERE id = ${object}`.execute(db));
  await sql`UPDATE document SET owner_id = NULL WHERE id = ${sent}`.execute(db);
  await sql`DELETE FROM document WHERE id = ${draft}`.execute(db);
  await assert.rejects(sql`DELETE FROM \`user\` WHERE id = ${owner}`.execute(db));
  await sql`DELETE FROM upload_reservation WHERE id = ${reservation}`.execute(db);
  await sql`DELETE FROM \`user\` WHERE id = ${owner}`.execute(db);
  const retained = await sql<{
    owner_id: string | null;
    file_id: string;
    page_id: string;
  }>`SELECT d.owner_id, f.id AS file_id, p.id AS page_id
    FROM document d JOIN document_file f ON f.document_id = d.id
    JOIN document_page p ON p.document_id = d.id AND p.file_id = f.id WHERE d.id = ${sent}`.execute(
    db,
  );
  assert.deepEqual(retained.rows, [{ owner_id: null, file_id: file, page_id: page }]);
  await assert.rejects(sql`DELETE FROM storage_object WHERE id = ${object}`.execute(db));
  const cleanup = await sql<{
    id: string;
  }>`SELECT id FROM storage_object WHERE id = ${pendingObject}`.execute(db);
  assert.equal(cleanup.rows[0]?.id, pendingObject);
  await verifyDraftRepository(db);
  console.info(upgrade ? 'DOCUMENT_SCHEMA_UPGRADE_PASS' : 'DOCUMENT_SCHEMA_FRESH_PASS');
} finally {
  await db.destroy();
}
