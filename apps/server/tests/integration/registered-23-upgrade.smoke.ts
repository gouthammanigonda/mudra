import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql, type MigrationProvider } from 'kysely';
import { loadConfig } from '../../src/app/config.js';
import { newObjectIdentity } from '../../src/domains/documents/private-object.js';
import { applyAtomicConfigDataStep } from '../../src/infrastructure/database/atomic-config-data-migration.js';
import {
  combinedCandidateProvider,
  combinedDevelopmentKeys,
  runCombinedMigrationRehearsal,
} from '../../src/infrastructure/database/combined-migration-candidate.js';
import { createDatabase } from '../../src/infrastructure/database/database.js';
import {
  requireMigrationLock,
  withMigrationConnection,
} from '../../src/infrastructure/database/migration-connection.js';
import { migrateDatabase } from '../../src/infrastructure/database/migrations.js';

const config = loadConfig();
const allowed = new Set([
  'mudra_combined_upgrade_20_test',
  'mudra_combined_upgrade_22_test',
  'mudra_combined_unrecorded_test',
]);
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
assert.ok(allowed.has(config.DB_NAME), `Unexpected DB_NAME: ${config.DB_NAME}`);

const keys = await combinedDevelopmentKeys();
assert.equal(keys.length, 23);

async function providerSlice(end: number): Promise<MigrationProvider> {
  const all = await combinedCandidateProvider.getMigrations();
  const subset = new Set(keys.slice(0, end));
  return {
    async getMigrations() {
      return Object.fromEntries(Object.entries(all).filter(([key]) => subset.has(key)));
    },
  };
}

// Builds an authentic historical 20-key or 22-key schema using Kysely's real Migrator
// and the atomic config data steps — never forged ledger INSERT rows.
async function installAuthenticPrefix(end: 20 | 22) {
  await withMigrationConnection(config, async (conn) => {
    await requireMigrationLock(conn);
    await migrateDatabase(conn, await providerSlice(8));
    assert.equal(await applyAtomicConfigDataStep(conn, config.DB_NAME, 'seed-v1'), 'applied');
    await migrateDatabase(conn, await providerSlice(18));
    assert.equal(await applyAtomicConfigDataStep(conn, config.DB_NAME, 'retention-v2'), 'applied');
    await migrateDatabase(conn, await providerSlice(end));
    const rows = (
      await sql<{ name: string; timestamp: string }>`
        SELECT name, timestamp FROM kysely_migration ORDER BY name`.execute(conn)
    ).rows;
    assert.equal(rows.length, end);
    assert.deepEqual(
      rows.map((r) => r.name),
      keys.slice(0, end),
    );
    return rows;
  });
}

async function readLedgerSnapshot() {
  const db = createDatabase(config);
  try {
    return (
      await sql<{ name: string; timestamp: string }>`
        SELECT name, timestamp FROM kysely_migration ORDER BY name`.execute(db)
    ).rows;
  } finally {
    await db.destroy();
  }
}

const phase = process.argv[2] ?? 'upgrade';
if (phase === 'seed-20') {
  await installAuthenticPrefix(20);
  const db = createDatabase(config);
  try {
    const userId = '00000000-0000-4000-8000-000000000020';
    const docId = '00000000-0000-4000-8000-000000000021';
    const obj = newObjectIdentity('ORIGINAL');
    const idemId = randomUUID();
    await sql`INSERT INTO \`user\` (id, name, email, emailVerified)
      VALUES (${userId}, 'Legacy 20 User', 'legacy20@example.invalid', 1)`.execute(db);
    await sql`INSERT INTO storage_object
      (id, object_key, kind, state, byte_size, sha256, content_type, created_at, verified_at)
      VALUES (${obj.id}, ${obj.key}, 'ORIGINAL', 'VERIFIED', 16, UNHEX(${'a'.repeat(64)}),
        'application/pdf', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(db);
    await sql`INSERT INTO document
      (id, owner_id, status, revision, resume_step, purge_generation, finalization_generation,
       last_meaningful_at, created_at, updated_at, purge_at, retention_config_revision, retention_days)
      VALUES (${docId}, ${userId}, 'DRAFT', 1, 1, 0, 0, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3),
        UTC_TIMESTAMP(3), UTC_TIMESTAMP(3) + INTERVAL 30 DAY, 2, 30)`.execute(db);
    await sql`INSERT INTO idempotency_record
      (id, document_id, scope_digest, operation, key_digest, request_fingerprint, result_ref, created_at, expires_at)
      VALUES (${idemId}, ${docId}, UNHEX(${'1'.repeat(64)}), 'upload-first',
        UNHEX(${'2'.repeat(64)}), UNHEX(${'3'.repeat(64)}),
        ${JSON.stringify({ fileId: randomUUID(), revision: '1', duplicateWarning: false })},
        UTC_TIMESTAMP(3), UTC_TIMESTAMP(3) + INTERVAL 1 DAY)`.execute(db);
  } finally {
    await db.destroy();
  }
  console.info('REGISTERED_23_SEED_20_PASS');
} else if (phase === 'seed-22') {
  await installAuthenticPrefix(22);
  const db = createDatabase(config);
  try {
    const userId = '00000000-0000-4000-8000-000000000022';
    const themeId = '00000000-0000-4000-8000-000000000023';
    await sql`INSERT INTO \`user\` (id, name, email, emailVerified)
      VALUES (${userId}, 'Legacy 22 User', 'legacy22@example.invalid', 1)`.execute(db);
    await sql`INSERT INTO custom_theme
      (id, user_id, name, name_normalized, base_preset, schema_version, revision, tokens, created_at, updated_at)
      VALUES (${themeId}, ${userId}, 'Preserved', 'preserved', 'Dark', 1, 1,
        '{"accent":"#ffaa00"}', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`.execute(db);
    await sql`INSERT INTO theme_preference
      (user_id, mode, preset_id, custom_theme_id, revision, updated_at)
      VALUES (${userId}, 'CUSTOM', NULL, ${themeId}, 1, UTC_TIMESTAMP(3))`.execute(db);
  } finally {
    await db.destroy();
  }
  console.info('REGISTERED_23_SEED_22_PASS');
} else if (phase === 'unrecorded') {
  await installAuthenticPrefix(20);
  const db = createDatabase(config);
  try {
    const before = await readLedgerSnapshot();
    // Simulate interrupted DDL: job table exists without a 0023 ledger entry.
    await sql`CREATE TABLE job (id CHAR(36) PRIMARY KEY)`.execute(db);
    await assert.rejects(runCombinedMigrationRehearsal(config));
    const after = await readLedgerSnapshot();
    assert.deepEqual(after, before);
  } finally {
    await db.destroy();
  }
  console.info('REGISTERED_23_UNRECORDED_DDL_DENIAL_PASS');
} else if (phase === 'upgrade-20' || phase === 'upgrade-22') {
  const prefixCount = phase === 'upgrade-20' ? 20 : 22;
  const expectedApplied = phase === 'upgrade-20' ? 3 : 1;
  const before = await readLedgerSnapshot();
  assert.equal(before.length, prefixCount);
  assert.deepEqual(
    before.map((r) => r.name),
    keys.slice(0, prefixCount),
  );

  // Registered provider upgrades exact historical baseline and is idempotent on repeat.
  assert.equal(await runCombinedMigrationRehearsal(config), expectedApplied);
  assert.equal(await runCombinedMigrationRehearsal(config), 0);

  const after = await readLedgerSnapshot();
  assert.equal(after.length, 23);
  assert.deepEqual(after.slice(0, prefixCount), before);
  assert.deepEqual(
    after.map((r) => r.name),
    keys,
  );

  // Pre-existing domain data must survive intact.
  const db = createDatabase(config);
  try {
    if (prefixCount === 20) {
      const preserved = await sql<{ c: string }>`
        SELECT CAST(COUNT(*) AS CHAR) AS c FROM document d
        JOIN idempotency_record i ON i.document_id = d.id
        WHERE d.id = '00000000-0000-4000-8000-000000000021'
          AND d.owner_id = '00000000-0000-4000-8000-000000000020'`.execute(db);
      assert.equal(preserved.rows[0]?.c, '1');
    } else {
      const preserved = await sql<{ c: string }>`
        SELECT CAST(COUNT(*) AS CHAR) AS c FROM custom_theme t
        JOIN theme_preference p ON p.user_id = t.user_id AND p.custom_theme_id = t.id
        WHERE t.id = '00000000-0000-4000-8000-000000000023'
          AND t.user_id = '00000000-0000-4000-8000-000000000022'`.execute(db);
      assert.equal(preserved.rows[0]?.c, '1');
    }
  } finally {
    await db.destroy();
  }

  // Old 20-key provider MUST reject the upgraded 23-key ledger.
  await withMigrationConnection(config, async (conn) => {
    await assert.rejects(migrateDatabase(conn, await providerSlice(20)));
  });

  console.info(
    prefixCount === 20
      ? 'REGISTERED_23_UPGRADE_20_TO_23_AND_OLD_20_DENIAL_PASS'
      : 'REGISTERED_23_UPGRADE_22_TO_23_AND_OLD_20_DENIAL_PASS',
  );
} else {
  throw new Error(`Unknown phase: ${phase}`);
}
