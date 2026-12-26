import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql, type Migration, type MigrationProvider, type Transaction } from 'kysely';
import { loadConfig } from '../../src/app/config.js';
import { createDatabase } from '../../src/infrastructure/database/database.js';
import { migrateDatabase } from '../../src/infrastructure/database/migrations.js';
import { runtimeConfigMigrations } from '../../src/infrastructure/database/runtime-config-migrations.js';
import { documentRehearsalMigrations } from '../../src/infrastructure/database/document-migrations.js';
import { identityDeletionChallengeMigration } from '../../src/infrastructure/database/identity-deletion-migration.js';
import { identityDeletionFenceMigration } from '../../src/infrastructure/database/identity-deletion-fence-migration.js';
import { readReservationSnapshot } from '../../src/infrastructure/database/document-reservation-snapshot.js';
import {
  readActive,
  readActiveV2,
  readHistory,
  readHistoryV2,
} from '../../src/infrastructure/database/runtime-config-repository.js';
import {
  runAtomicConfigDataMigration,
  type AtomicConfigStep,
} from '../../src/infrastructure/database/atomic-config-data-migration.js';
import { backfillLegacyRetentionPins } from '../../src/infrastructure/database/retention-document-backfill.js';
import {
  addRetentionPinColumns,
  extendRetentionHistoryCheck,
} from '../../src/infrastructure/database/retention-migration-candidate.js';
import { createConfigurationServiceV2 } from '../../src/domains/runtime-config/configuration-service.js';
import { verifyRetentionConfigHttp } from './retention-config-v2-http.js';
import { verifyDeletionFence } from './deletion-fence.js';
import { verifyDeletionHttp } from './deletion-http.js';
import { seedPolicyV2 } from '../../src/domains/runtime-config/retention-policy.js';
import { seedLimits } from '../../src/domains/runtime-config/limits.js';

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

// Exercise the candidate ledger in disposable MySQL without changing either CLI provider.
const coordinatedMigrations: MigrationProvider = {
  async getMigrations() {
    return {
      '0010_identity_delete_challenge': identityDeletionChallengeMigration,
      ...(await documentRehearsalMigrations.getMigrations()),
    };
  },
};

// Append only in the disposable ledger. These names are not permanent allocations.
const completeDdlRehearsalMigrations: MigrationProvider = {
  async getMigrations() {
    return {
      ...(await coordinatedMigrations.getMigrations()),
      '0016_identity_delete_fence': identityDeletionFenceMigration,
      '0017_retention_history_check': { up: extendRetentionHistoryCheck },
      '0018_document_retention_pins': { up: addRetentionPinColumns },
    };
  },
};

const retentionDataKey = '0019_retention_config_v2_data';

// Disposable provider only. Preserve the separate, explicitly selected runtime providers.
function withRetentionDataMigration(up: Migration['up']): MigrationProvider {
  return {
    async getMigrations() {
      return {
        ...(await completeDdlRehearsalMigrations.getMigrations()),
        [retentionDataKey]: { up },
      };
    },
  };
}

const migrationLock = 'ea586330-2c93-47c8-908d-981d9d270f9d';

// Interrupt the actual migrator at a blocked SQL statement, not a simulated lost reply.
async function interruptMigration(
  step: AtomicConfigStep,
  block: (tx: Transaction<Record<string, never>>) => Promise<unknown>,
  statement: string,
) {
  let operation: Promise<boolean> | undefined;
  let killedId: number | undefined;
  try {
    await db
      .transaction()
      .setIsolationLevel('repeatable read')
      .execute(async (tx) => {
        await block(tx);
        operation = runAtomicConfigDataMigration(config, step).then(
          () => false,
          () => true,
        );
        for (let i = 0; i < 100; i++) {
          const result = await sql<{ id: number; info: string | null }>`SELECT
            ID AS id, INFO AS info FROM information_schema.PROCESSLIST
            WHERE ID = IS_USED_LOCK(${migrationLock})`.execute(db);
          const holder = result.rows[0];
          if (holder?.info?.includes(statement)) {
            const id = Number(holder.id);
            assert.ok(Number.isSafeInteger(id) && id > 0);
            killedId = id;
            await sql.raw('KILL CONNECTION ' + id).execute(db);
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        assert.fail('Must interrupt the migration at the blocked statement');
      });
  } finally {
    if (operation) assert.equal(await operation, true, 'Interrupted migration must fail');
  }
  // MySQL releases advisory locks asynchronously during KILL CONNECTION teardown.
  let holder: number | null = null;
  for (let i = 0; i < 100; i++) {
    const lock = await sql<{ holder: number | null }>`SELECT
      IS_USED_LOCK(${migrationLock}) AS holder`.execute(db);
    holder =
      lock.rows[0]?.holder === null || lock.rows[0]?.holder === undefined
        ? null
        : Number(lock.rows[0].holder);
    if (holder === null || holder !== killedId) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.equal(holder, null);
}

async function insertOwner() {
  await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
    VALUES (${owner},'Synthetic', 'document-fixture@example.invalid',1)`.execute(db);
}

try {
  const upgrade = config.DB_NAME === 'mudra_doc_upgrade_test';
  if (upgrade) {
    assert.equal((await migrateDatabase(db)).length, 6);
    await insertOwner();
  }
  const seedDdl: MigrationProvider = {
    async getMigrations() {
      const migrations = await runtimeConfigMigrations.getMigrations();
      return Object.fromEntries(
        Object.entries(migrations).filter(
          ([name]) => name !== '0009_runtime_product_config_v1_seed',
        ),
      );
    },
  };
  assert.equal((await migrateDatabase(db, seedDdl)).length, upgrade ? 2 : 8);
  const readLedgerNames = async (database = db) =>
    (
      await sql<{ name: string }>`SELECT name FROM kysely_migration ORDER BY name`.execute(database)
    ).rows.map(({ name }) => name);
  const seedPriorLedger = await readLedgerNames();
  assert.equal(seedPriorLedger.length, 8);
  if (upgrade) {
    // Disposable drift fixtures: none may be repaired or acknowledged by the migrator.
    // MEMORY accepts the existing VARCHAR primary key without MyISAM's 1000-byte limit.
    await sql`ALTER TABLE kysely_migration ENGINE=MEMORY`.execute(db);
    try {
      await assert.rejects(
        runAtomicConfigDataMigration(config, 'seed-v1'),
        /Unexpected migration storage engine/,
      );
      assert.deepEqual(await readLedgerNames(), seedPriorLedger);
    } finally {
      await sql`ALTER TABLE kysely_migration ENGINE=InnoDB`.execute(db);
    }
    await sql`ALTER TABLE runtime_product_config
      ALTER CHECK chk_runtime_config_object NOT ENFORCED`.execute(db);
    try {
      await assert.rejects(
        runAtomicConfigDataMigration(config, 'seed-v1'),
        /Missing migration constraint/,
      );
      assert.deepEqual(await readLedgerNames(), seedPriorLedger);
    } finally {
      await sql`ALTER TABLE runtime_product_config
        ALTER CHECK chk_runtime_config_object ENFORCED`.execute(db);
    }
    await sql`UPDATE kysely_migration SET name = '0008_synthetic_drift'
      WHERE name = '0008_runtime_product_config_history'`.execute(db);
    try {
      const drifted = await readLedgerNames();
      await assert.rejects(
        runAtomicConfigDataMigration(config, 'seed-v1'),
        /Unexpected migration predecessor ledger/,
      );
      assert.deepEqual(await readLedgerNames(), drifted);
    } finally {
      await sql`UPDATE kysely_migration SET name = '0008_runtime_product_config_history'
        WHERE name = '0008_synthetic_drift'`.execute(db);
    }
    assert.deepEqual(await readLedgerNames(), seedPriorLedger);
    for (const table of ['runtime_product_config', 'runtime_product_config_history']) {
      const count = await sql<{ total: number }>`SELECT COUNT(*) AS total
        FROM ${sql.table(table)}`.execute(db);
      assert.equal(Number(count.rows[0]?.total), 0);
    }
    console.info('MIG_SAFE_TARGET_DRIFT_REJECTION_PASS');
  }
  // Reject the final ledger INSERT after the actual seed DML. All rows must roll back.
  await sql`ALTER TABLE kysely_migration ADD CONSTRAINT synthetic_seed_failure
    CHECK (name <> '0009_runtime_product_config_v1_seed')`.execute(db);
  try {
    await assert.rejects(runAtomicConfigDataMigration(config, 'seed-v1'));
    assert.deepEqual(await readLedgerNames(), seedPriorLedger);
    for (const table of ['runtime_product_config', 'runtime_product_config_history']) {
      const count = await sql<{ total: number }>`SELECT COUNT(*) AS total
        FROM ${sql.table(table)}`.execute(db);
      assert.equal(Number(count.rows[0]?.total), 0);
    }
  } finally {
    await sql`ALTER TABLE kysely_migration DROP CHECK synthetic_seed_failure`.execute(db);
  }
  // Lock the empty history key range so the second seed INSERT cannot complete.
  await interruptMigration(
    'seed-v1',
    (tx) =>
      sql`SELECT revision FROM runtime_product_config_history WHERE revision = 1 FOR UPDATE`.execute(
        tx,
      ),
    'INSERT INTO runtime_product_config_history',
  );
  assert.deepEqual(await readLedgerNames(), seedPriorLedger);
  for (const table of ['runtime_product_config', 'runtime_product_config_history']) {
    const count = await sql<{ total: number }>`SELECT COUNT(*) AS total
      FROM ${sql.table(table)}`.execute(db);
    assert.equal(Number(count.rows[0]?.total), 0);
  }
  console.info('MIG_SAFE_SEED_CONNECTION_LOSS_PASS');
  if (upgrade) {
    await assert.rejects(async () => {
      assert.equal(await runAtomicConfigDataMigration(config, 'seed-v1'), 'applied');
      throw new Error('Synthetic lost seed acknowledgement');
    }, /Synthetic lost seed acknowledgement/);
    assert.equal(await runAtomicConfigDataMigration(config, 'seed-v1'), 'already-complete');
    console.info('MIG_SAFE_SEED_LOST_ACK_PASS');
  } else {
    const seedResults = await Promise.all([
      runAtomicConfigDataMigration(config, 'seed-v1'),
      runAtomicConfigDataMigration(config, 'seed-v1'),
    ]);
    assert.deepEqual(seedResults.sort(), ['already-complete', 'applied']);
  }
  assert.equal((await migrateDatabase(db, runtimeConfigMigrations)).length, 0);
  assert.deepEqual(await readActive(db, 'advisory'), { revision: '1', limits: seedLimits });
  assert.equal((await readHistory(db)).data.length, 1);
  console.info(upgrade ? 'MIG_SAFE_SEED_IDENTITY_UPGRADE_PASS' : 'MIG_SAFE_SEED_FRESH_PASS');
  const base = Object.keys(await runtimeConfigMigrations.getMigrations()).sort();
  const candidates = [
    '0010_identity_delete_challenge',
    ...Object.keys(await documentRehearsalMigrations.getMigrations())
      .filter((name) => !base.includes(name))
      .sort(),
  ];
  const expected = [...base, ...candidates];
  assert.equal(expected.length, 15);
  const applied = await migrateDatabase(db, coordinatedMigrations);
  assert.deepEqual(
    applied.map(({ migrationName }) => migrationName),
    candidates,
  );
  assert.equal((await migrateDatabase(db, coordinatedMigrations)).length, 0);
  await assert.rejects(migrateDatabase(db, runtimeConfigMigrations));
  await assert.rejects(migrateDatabase(db, documentRehearsalMigrations));
  await assert.rejects(migrateDatabase(db));
  const ledger = await sql<{
    name: string;
  }>`SELECT name FROM kysely_migration ORDER BY name`.execute(db);
  assert.deepEqual(
    ledger.rows.map(({ name }) => name),
    expected,
  );
  if (!upgrade) await insertOwner();

  const sessionId = randomUUID();
  const challengeId = randomUUID();
  function insertChallenge(userId: string) {
    return sql`INSERT INTO identity_delete_challenge
      (user_id, session_id, challenge_id, code_digest, expires_at, failed_attempts, issued_at)
      VALUES (${userId}, ${sessionId}, ${challengeId}, UNHEX(REPEAT('00', 32)),
        UTC_TIMESTAMP(3) + INTERVAL 10 MINUTE, 0, UTC_TIMESTAMP(3))`.execute(db);
  }
  await assert.rejects(insertChallenge(randomUUID()), { code: 'ER_NO_REFERENCED_ROW_2' });
  await insertChallenge(owner);
  await assert.rejects(insertChallenge(owner), { code: 'ER_DUP_ENTRY' });
  await assert.rejects(sql`DELETE FROM \`user\` WHERE id = ${owner}`.execute(db), {
    code: 'ER_ROW_IS_REFERENCED_2',
  });
  await sql`DELETE FROM identity_delete_challenge WHERE user_id = ${owner}`.execute(db);
  console.info(upgrade ? 'COORDINATED_LEDGER_UPGRADE_PASS' : 'COORDINATED_LEDGER_FRESH_PASS');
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

  // Rehearse retention DDL and data upgrade only on this disposable document database.
  const beforeHistory = await readHistory(db);
  // Register the remaining reviewed DDL candidates in one disposable ledger.
  // Retain the legacy fixtures above so this also rehearses forward upgrade.
  const remainingDdl = [
    '0016_identity_delete_fence',
    '0017_retention_history_check',
    '0018_document_retention_pins',
  ];
  if (upgrade) {
    // MySQL commits this ALTER independently. Inject a failure before the
    // stock migrator records the last DDL entry.
    const interruptedDdl: MigrationProvider = {
      async getMigrations() {
        return {
          ...(await completeDdlRehearsalMigrations.getMigrations()),
          '0018_document_retention_pins': {
            async up(database) {
              await addRetentionPinColumns(database);
              throw new Error('Synthetic DDL ledger interruption');
            },
          },
        };
      },
    };
    const readDdlLedger = async () =>
      (
        await sql<{ name: string }>`SELECT name FROM kysely_migration ORDER BY name`.execute(db)
      ).rows.map(({ name }) => name);
    await assert.rejects(migrateDatabase(db, interruptedDdl));
    const incompleteLedger = [...expected, ...remainingDdl.slice(0, 2)];
    assert.deepEqual(await readDdlLedger(), incompleteLedger);
    const readDdl = async () => (await sql`SHOW CREATE TABLE document`.execute(db)).rows;
    const appliedDdl = await readDdl();
    const columns = await sql<{
      name: string;
      column_type: string;
      nullable: string;
    }>`SELECT COLUMN_NAME AS name, COLUMN_TYPE AS column_type, IS_NULLABLE AS nullable
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'document'
      AND COLUMN_NAME IN ('retention_config_revision', 'retention_days')
      ORDER BY COLUMN_NAME`.execute(db);
    assert.deepEqual(columns.rows, [
      { name: 'retention_config_revision', column_type: 'bigint unsigned', nullable: 'YES' },
      { name: 'retention_days', column_type: 'smallint unsigned', nullable: 'YES' },
    ]);
    // Ordinary retry must not acknowledge the duplicate ALTER.
    await assert.rejects(migrateDatabase(db, completeDdlRehearsalMigrations));
    assert.deepEqual(await readDdlLedger(), incompleteLedger);
    assert.deepEqual(await readDdl(), appliedDdl);
    await assert.rejects(
      sql`UPDATE document SET retention_days = 30 WHERE id = ${draft}`.execute(db),
    );
    await assert.rejects(
      sql`UPDATE document SET retention_config_revision = 1, retention_days = 0
        WHERE id = ${draft}`.execute(db),
    );
    console.info('RETENTION_DDL_LEDGER_GAP_FAIL_CLOSED_PASS');

    // Only this known disposable fixture is eligible for completion. This is
    // not a general repair routine or permission to repair a production ledger.
    const verifiedFixtureProvider: MigrationProvider = {
      async getMigrations() {
        return {
          ...(await completeDdlRehearsalMigrations.getMigrations()),
          '0018_document_retention_pins': {
            async up(database) {
              assert.deepEqual(
                (await sql`SHOW CREATE TABLE document`.execute(database)).rows,
                appliedDdl,
              );
            },
          },
        };
      },
    };
    assert.deepEqual(
      (await migrateDatabase(db, verifiedFixtureProvider)).map(
        ({ migrationName }) => migrationName,
      ),
      [remainingDdl[2]],
    );
    assert.deepEqual(await readDdl(), appliedDdl);
    assert.deepEqual(await readHistory(db), beforeHistory);
    console.info('RETENTION_DDL_VERIFIED_FIXTURE_REPAIR_PASS');
  } else {
    const extended = await migrateDatabase(db, completeDdlRehearsalMigrations);
    assert.deepEqual(
      extended.map(({ migrationName }) => migrationName),
      remainingDdl,
    );
  }
  assert.equal((await migrateDatabase(db, completeDdlRehearsalMigrations)).length, 0);
  await assert.rejects(migrateDatabase(db, coordinatedMigrations));
  const extendedLedger = await sql<{
    name: string;
  }>`SELECT name FROM kysely_migration ORDER BY name`.execute(db);
  assert.deepEqual(
    extendedLedger.rows.map(({ name }) => name),
    [...expected, ...remainingDdl],
  );
  console.info(upgrade ? 'COORDINATED_DDL_UPGRADE_PASS' : 'COORDINATED_DDL_FRESH_PASS');
  await assert.rejects(
    sql`UPDATE document SET retention_days = 30 WHERE id = ${draft}`.execute(db),
  );
  await sql`UPDATE document SET purge_at = last_meaningful_at WHERE id = ${draft}`.execute(db);
  await assert.rejects(
    db.transaction().execute(backfillLegacyRetentionPins),
    /Legacy retention deadline/,
  );
  await sql`UPDATE document SET purge_at = NULL WHERE id = ${draft}`.execute(db);
  // Exercise the actual candidate module instead of the earlier inline fixture.
  const priorLedger = [...expected, ...remainingDdl];
  const dataProvider = withRetentionDataMigration(async () => {
    throw new Error('Use the reviewed atomic data migration path');
  });
  const readPinRows = async () =>
    (
      await sql`SELECT id, retention_config_revision, retention_days, purge_at
        FROM document ORDER BY id`.execute(db)
    ).rows;
  const beforePinRows = await readPinRows();
  await sql`ALTER TABLE kysely_migration ADD CONSTRAINT synthetic_retention_failure
    CHECK (name <> '0019_retention_config_v2_data')`.execute(db);
  try {
    await assert.rejects(runAtomicConfigDataMigration(config, 'retention-v2'));
    assert.deepEqual(await readLedgerNames(), priorLedger);
    assert.deepEqual(await readHistory(db), beforeHistory);
    assert.deepEqual(await readActive(db, 'advisory'), { revision: '1', limits: seedLimits });
    assert.deepEqual(await readPinRows(), beforePinRows);
  } finally {
    await sql`ALTER TABLE kysely_migration DROP CHECK synthetic_retention_failure`.execute(db);
  }
  await assert.rejects(migrateDatabase(db, dataProvider));
  assert.deepEqual(await readLedgerNames(), priorLedger);
  console.info('MIG_SAFE_RETENTION_ROLLBACK_PASS');

  // A different connection owns the migration lock. The real module must
  // reject within its bounded acquisition timeout, with no changes.
  await db.connection().execute(async (connection) => {
    const lock = await sql<{ acquired: number | null }>`SELECT
      GET_LOCK(${migrationLock}, 0) AS acquired`.execute(connection);
    assert.equal(lock.rows[0]?.acquired, 1);
    try {
      await assert.rejects(
        runAtomicConfigDataMigration(config, 'retention-v2'),
        /Migration lock unavailable/,
      );
      assert.deepEqual(await readLedgerNames(connection), priorLedger);
      assert.deepEqual(await readActive(connection, 'advisory'), {
        revision: '1',
        limits: seedLimits,
      });
    } finally {
      await sql`SELECT RELEASE_LOCK(${migrationLock})`.execute(connection);
    }
  });
  console.info('MIG_SAFE_LOCK_TIMEOUT_PASS');
  // Block the history read after the retention pin writes; killing must undo the pins.
  await interruptMigration(
    'retention-v2',
    (tx) =>
      sql`SELECT revision FROM runtime_product_config_history WHERE revision = 1 FOR UPDATE`.execute(
        tx,
      ),
    'FROM runtime_product_config_history ORDER BY runtime_product_config_history.revision DESC LIMIT 1001 FOR UPDATE',
  );
  assert.deepEqual(await readLedgerNames(), priorLedger);
  assert.deepEqual(await readHistory(db), beforeHistory);
  assert.deepEqual(await readActive(db, 'advisory'), { revision: '1', limits: seedLimits });
  assert.deepEqual(await readPinRows(), beforePinRows);
  console.info('MIG_SAFE_RETENTION_CONNECTION_LOSS_PASS');
  if (upgrade) {
    await assert.rejects(async () => {
      assert.equal(await runAtomicConfigDataMigration(config, 'retention-v2'), 'applied');
      throw new Error('Synthetic lost migration acknowledgement');
    }, /Synthetic lost migration acknowledgement/);
    assert.equal(await runAtomicConfigDataMigration(config, 'retention-v2'), 'already-complete');
    console.info('MIG_SAFE_LOST_ACK_PASS');
  } else {
    const results = await Promise.all([
      runAtomicConfigDataMigration(config, 'retention-v2'),
      runAtomicConfigDataMigration(config, 'retention-v2'),
    ]);
    assert.deepEqual(results.sort(), ['already-complete', 'applied']);
    console.info('MIG_SAFE_SINGLE_WINNER_PASS');
  }
  assert.deepEqual(await readLedgerNames(), [...priorLedger, retentionDataKey]);
  assert.equal(await runAtomicConfigDataMigration(config, 'retention-v2'), 'already-complete');
  assert.equal((await migrateDatabase(db, dataProvider)).length, 0);
  const migrated = await readActiveV2(db, 'advisory');
  assert.deepEqual(migrated, { revision: '2', limits: seedPolicyV2 });
  await assert.rejects(readActive(db, 'advisory'));
  assert.deepEqual(await readActiveV2(db, 'advisory'), migrated);
  const historyV2 = await readHistoryV2(db);
  assert.equal(historyV2.data.length, 2);
  assert.equal(historyV2.data[0]?.actorUserId, null);
  assert.equal(historyV2.data[0]?.previousSchemaVersion, 1);
  assert.deepEqual(historyV2.data[0]?.previousLimits, seedLimits);
  assert.deepEqual(historyV2.data[1]?.newLimits, beforeHistory.data[0]?.newLimits);
  assert.equal(historyV2.data[1]?.changedAt, beforeHistory.data[0]?.changedAt);

  const readPins = async (database = db) =>
    (
      await sql<{
        id: string;
        retention_days: number | null;
        revision: string | null;
        matches_anchor: number | null;
        no_deadline: number;
      }>`SELECT id, retention_days, CAST(retention_config_revision AS CHAR) AS revision,
      purge_at = DATE_ADD(last_meaningful_at, INTERVAL 30 DAY) AS matches_anchor,
      purge_at IS NULL AS no_deadline FROM document ORDER BY id`.execute(database)
    ).rows;
  const beforePins = await readPins();
  assert.equal(beforePins.length, 2);
  assert.deepEqual(
    beforePins.find((row) => row.id === draft),
    {
      id: draft,
      retention_days: 30,
      revision: '1',
      matches_anchor: 1,
      no_deadline: 0,
    },
  );
  assert.deepEqual(
    beforePins.find((row) => row.id === sent),
    {
      id: sent,
      retention_days: null,
      revision: null,
      matches_anchor: null,
      no_deadline: 1,
    },
  );
  assert.deepEqual(await readLedgerNames(), [...expected, ...remainingDdl, retentionDataKey]);
  assert.equal((await migrateDatabase(db, dataProvider)).length, 0);
  await assert.rejects(migrateDatabase(db, completeDdlRehearsalMigrations));
  console.info(upgrade ? 'COORDINATED_DATA_UPGRADE_PASS' : 'COORDINATED_DATA_FRESH_PASS');

  const service = createConfigurationServiceV2(db);
  assert.deepEqual(await service.readAdvisory(), { revision: '2', limits: seedLimits });
  await db.transaction().execute(async (tx) => {
    assert.deepEqual(await service.readForAdmission(tx), migrated);
    assert.equal(
      (await service.writeLocked(tx, owner, '2', { inactiveDraftRetentionDays: 15 })).kind,
      'invalid',
    );
    assert.equal(
      (await service.writeLocked(tx, owner, '2', { inactiveDraftRetentionDays: 30 })).kind,
      'unchanged',
    );
  });
  await verifyRetentionConfigHttp(db, config);
  const syntheticService = createConfigurationServiceV2(db, () => true);
  await db.transaction().execute(async (tx) => {
    assert.equal(
      (await syntheticService.writeLocked(tx, owner, '2', { inactiveDraftRetentionDays: 15 })).kind,
      'changed',
    );
  });
  assert.equal((await syntheticService.listHistory()).data[0]?.actorUserId, owner);
  assert.deepEqual(await readPins(), beforePins);
  assert.deepEqual(await readReservationSnapshot(db, reservation), {
    revision: '18446744073709551615',
    limits: pinned,
  });
  // The injected policy admits a synthetic change only; production defaults stay approved.
  const updatedPolicy = await readActiveV2(db, 'advisory');
  const updatedHistory = await readHistoryV2(db);
  assert.equal(updatedPolicy.revision, '3');
  assert.equal(updatedPolicy.limits.inactiveDraftRetentionDays, 15);
  assert.equal(await runAtomicConfigDataMigration(config, 'retention-v2'), 'already-complete');
  assert.deepEqual(await readActiveV2(db, 'advisory'), updatedPolicy);
  assert.deepEqual(await readHistoryV2(db), updatedHistory);
  assert.deepEqual(await readPins(), beforePins);
  assert.deepEqual(await readLedgerNames(), [...priorLedger, retentionDataKey]);

  // Valid JSON can still disagree with the audit chain; reject without rewriting it.
  await sql`UPDATE runtime_product_config SET limits_json =
    JSON_SET(limits_json, '$.inactiveDraftRetentionDays', 20) WHERE id = 1`.execute(db);
  try {
    await assert.rejects(
      runAtomicConfigDataMigration(config, 'retention-v2'),
      /Invalid configuration history chain/,
    );
    assert.equal((await readActiveV2(db, 'advisory')).limits.inactiveDraftRetentionDays, 20);
    assert.deepEqual(await readHistoryV2(db), updatedHistory);
  } finally {
    await sql`UPDATE runtime_product_config SET limits_json =
      JSON_SET(limits_json, '$.inactiveDraftRetentionDays', 15) WHERE id = 1`.execute(db);
  }
  assert.equal(await runAtomicConfigDataMigration(config, 'retention-v2'), 'already-complete');
  console.info('MIG_SAFE_UPDATED_POLICY_NOOP_PASS');
  if (upgrade) {
    await sql`UPDATE document SET purge_at = DATE_ADD(purge_at, INTERVAL 1 SECOND)
      WHERE id = ${draft}`.execute(db);
    try {
      await assert.rejects(
        runAtomicConfigDataMigration(config, 'retention-v2'),
        /Retention pins require reconciliation/,
      );
    } finally {
      await sql`UPDATE document SET purge_at = DATE_SUB(purge_at, INTERVAL 1 SECOND)
        WHERE id = ${draft}`.execute(db);
    }
    // Drive the real service beyond the retained audit window using synthetic policy.
    await db.transaction().execute(async (tx) => {
      for (let revision = 3; revision < 1003; revision += 1) {
        const result = await syntheticService.writeLocked(tx, owner, String(revision), {
          inactiveDraftRetentionDays: revision % 2 === 1 ? 16 : 15,
        });
        assert.equal(result.kind, 'changed');
      }
    });
    const pruned = await readHistoryV2(db);
    assert.equal(pruned.meta.oldestRetainedRevision, '4');
    const prunedActive = await readActiveV2(db, 'advisory');
    assert.equal(prunedActive.revision, '1003');
    assert.equal(await runAtomicConfigDataMigration(config, 'retention-v2'), 'already-complete');
    assert.deepEqual(await readHistoryV2(db), pruned);
    assert.deepEqual(await readActiveV2(db, 'advisory'), prunedActive);
    assert.deepEqual(await readPins(), beforePins);
    assert.deepEqual(await readLedgerNames(), [...priorLedger, retentionDataKey]);
    console.info('MIG_SAFE_PRUNED_HISTORY_NOOP_PASS');
  }
  console.info('RETENTION_CONFIG_V2_REHEARSAL_PASS');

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
  console.info(upgrade ? 'DOCUMENT_SCHEMA_UPGRADE_PASS' : 'DOCUMENT_SCHEMA_FRESH_PASS');
  await verifyDeletionFence(db, config);
  await verifyDeletionHttp(db, config);
} finally {
  await db.destroy();
}
