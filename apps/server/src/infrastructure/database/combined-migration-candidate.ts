import { sql, type MigrationProvider } from 'kysely';
import type { Config } from '../../app/config.js';
import { applyAtomicConfigDataStep } from './atomic-config-data-migration.js';
import { documentRehearsalMigrations } from './document-migrations.js';
import { identityDeletionChallengeMigration } from './identity-deletion-migration.js';
import { identityDeletionFenceMigration } from './identity-deletion-fence-migration.js';
import {
  requireMigrationLock,
  withMigrationConnection,
  type MigrationConnection,
} from './migration-connection.js';
import { migrateDatabase } from './migrations.js';
import {
  addRetentionPinColumns,
  extendRetentionHistoryCheck,
} from './retention-migration-candidate.js';
import { runtimeConfigMigrations } from './runtime-config-migrations.js';
import { themeMigrationKeys, themeTableDdl } from './theme-table-ddl.js';
import {
  uploadIdempotencyKey,
  uploadIdempotencyMigration,
} from './upload-idempotency-migration.js';

const seedKey = '0009_runtime_product_config_v1_seed';
const retentionKey = '0019_retention_config_v2_data';
type RehearsalTarget = 20 | 21 | 22;

function refuseDataStep(): never {
  throw new Error('Use the atomic data migration path');
}

// Disposable coordinated provider. These are not permanent migration allocations.
// Keep the frozen historical providers unchanged; never invoke their seed callback here.
const candidate: MigrationProvider = {
  async getMigrations() {
    return {
      ...(await documentRehearsalMigrations.getMigrations()),
      '0010_identity_delete_challenge': identityDeletionChallengeMigration,
      '0016_identity_delete_fence': identityDeletionFenceMigration,
      '0017_retention_history_check': { up: extendRetentionHistoryCheck },
      '0018_document_retention_pins': { up: addRetentionPinColumns },
      [seedKey]: { up: refuseDataStep },
      [retentionKey]: { up: refuseDataStep },
      [uploadIdempotencyKey]: uploadIdempotencyMigration,
      [themeMigrationKeys[0]]: {
        up: async (db) => {
          await sql.raw(themeTableDdl.customTheme).execute(db);
        },
      },
      [themeMigrationKeys[1]]: {
        up: async (db) => {
          await sql.raw(themeTableDdl.preference).execute(db);
        },
      },
    };
  },
};

async function readLedger(db: MigrationConnection, name: string) {
  const target = await sql<{ name: string }>`SELECT DATABASE() AS name`.execute(db);
  if (target.rows[0]?.name !== name) throw new Error('Unexpected migration database');
  const tables = await sql<{ name: string }>`SELECT TABLE_NAME AS name
    FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`.execute(db);
  if (!tables.rows.some((row) => row.name === 'kysely_migration')) {
    if (tables.rows.length !== 0) throw new Error('Unrecorded schema requires reconciliation');
    return [];
  }
  const result = await sql<{ name: string }>`SELECT name FROM kysely_migration
    ORDER BY name`.execute(db);
  return result.rows.map((row) => row.name);
}

function requirePrefix(actual: string[], expected: string[]) {
  if (actual.length > expected.length || actual.some((name, i) => name !== expected[i])) {
    throw new Error('Unexpected migration ledger');
  }
}

async function verifyThemeTables(db: MigrationConnection, applied: number) {
  const result = await sql<{ name: string; engine: string }>`SELECT TABLE_NAME AS name,
    ENGINE AS engine FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('custom_theme','theme_preference')`.execute(
    db,
  );
  const expected = ['custom_theme', 'theme_preference'].slice(0, Math.max(0, applied - 20));
  if (
    result.rows.length !== expected.length ||
    result.rows.some(({ name, engine }) => !expected.includes(name) || engine !== 'InnoDB')
  ) {
    throw new Error('Theme DDL requires reconciliation');
  }
}

async function applyDdl(
  connection: MigrationConnection,
  config: Config,
  keys: string[],
  end: number,
) {
  await requireMigrationLock(connection);
  const migrations = await candidate.getMigrations();
  const provider: MigrationProvider = {
    async getMigrations() {
      const prefix = keys.slice(0, end);
      return Object.fromEntries(Object.entries(migrations).filter(([key]) => prefix.includes(key)));
    },
  };
  const before = await readLedger(connection, config.DB_NAME);
  requirePrefix(before, keys.slice(0, end));
  if (![0, 6, 8, 9, 18, 19, 20, 21, 22].includes(before.length)) {
    throw new Error('Partial DDL requires reconciliation');
  }
  await verifyThemeTables(connection, before.length);
  // Kysely acquires the same lock recursively on this connection.
  const results = await migrateDatabase(connection, provider);
  await requireMigrationLock(connection);
  const after = await readLedger(connection, config.DB_NAME);
  requirePrefix(after, keys.slice(0, end));
  if (after.length !== end) throw new Error('Incomplete migration ledger');
  await verifyThemeTables(connection, after.length);
  return results.length;
}

const rehearsalDatabases = [
  'mudra_combined_fresh_test',
  'mudra_combined_identity_test',
  'mudra_combined_config_test',
  'mudra_combined_theme_upgrade_test',
];

// Explicitly restricted to disposable CI. No hosted use or permanent registration.
// Exclusive migration ownership and writer quiescence are still required across phases.
export async function runCombinedMigrationRehearsal(config: Config, target: RehearsalTarget = 20) {
  if (
    process.env.CI !== 'true' ||
    config.DB_HOST !== '127.0.0.1' ||
    config.DB_USER !== 'mudra_test' ||
    config.DB_PASSWORD !== 'synthetic-test-only' ||
    !rehearsalDatabases.includes(config.DB_NAME) ||
    ![20, 21, 22].includes(target) ||
    (target === 21 && config.DB_NAME !== 'mudra_combined_theme_upgrade_test')
  ) {
    throw new Error('Combined migration rehearsal requires disposable CI');
  }
  const keys = Object.keys(await candidate.getMigrations())
    .sort()
    .slice(0, target);
  const seedKeys = Object.keys(await runtimeConfigMigrations.getMigrations()).sort();
  if (
    keys.length !== target ||
    seedKeys.length !== 9 ||
    keys[8] !== seedKey ||
    keys[18] !== retentionKey ||
    keys[19] !== uploadIdempotencyKey ||
    (target >= 21 && keys[20] !== themeMigrationKeys[0]) ||
    (target === 22 && keys[21] !== themeMigrationKeys[1])
  ) {
    throw new Error('Unexpected candidate migration keys');
  }
  requirePrefix(seedKeys, keys);
  return withMigrationConnection(config, async (db) => {
    const initial = await readLedger(db, config.DB_NAME);
    requirePrefix(initial, keys);
    if (![0, 6, 8, 9, 18, 19, 20, 21, 22].includes(initial.length)) {
      throw new Error('Partial DDL requires reconciliation');
    }
    await verifyThemeTables(db, initial.length);
    let applied = 0;
    if (initial.length < 9) {
      applied += await applyDdl(db, config, keys, 8);
      if ((await applyAtomicConfigDataStep(db, config.DB_NAME, 'seed-v1')) === 'applied')
        applied += 1;
    }
    if (initial.length < 18) applied += await applyDdl(db, config, keys, 18);
    if ((await applyAtomicConfigDataStep(db, config.DB_NAME, 'retention-v2')) === 'applied')
      applied += 1;
    if (initial.length < 20) applied += await applyDdl(db, config, keys, 20);
    if (initial.length < 21 && target >= 21) applied += await applyDdl(db, config, keys, 21);
    if (initial.length < 22 && target === 22) applied += await applyDdl(db, config, keys, 22);
    const final = await readLedger(db, config.DB_NAME);
    requirePrefix(final, keys);
    if (final.length !== keys.length) throw new Error('Incomplete combined migration ledger');
    await sql`SELECT id, document_id, scope_digest, operation, key_digest, request_fingerprint,
      result_ref, created_at, expires_at FROM idempotency_record LIMIT 0`.execute(db);
    return applied;
  });
}
