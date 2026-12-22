import { sql, type Kysely, type MigrationProvider } from 'kysely';
import type { Config } from '../../app/config.js';
import { applyAtomicConfigDataStep } from './atomic-config-data-migration.js';
import {
  dbProp001ThemeTableDdl,
  installBackgroundJobCandidateSchema,
} from './db-prop-001-migration-candidate.js';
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
import {
  uploadIdempotencyKey,
  uploadIdempotencyMigration,
} from './upload-idempotency-migration.js';

const seedKey = '0009_runtime_product_config_v1_seed';
const retentionKey = '0019_retention_config_v2_data';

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
      '0021_custom_theme': {
        up: async (db: Kysely<unknown>) => {
          await sql.raw(dbProp001ThemeTableDdl.customTheme).execute(db);
        },
      },
      '0022_theme_preference': {
        up: async (db: Kysely<unknown>) => {
          await sql.raw(dbProp001ThemeTableDdl.preference).execute(db);
        },
      },
      '0023_background_job': { up: installBackgroundJobCandidateSchema },
    };
  },
};

export const combinedCandidateProvider = candidate;

export async function combinedDevelopmentKeys() {
  return Object.keys(await candidate.getMigrations()).sort();
}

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
  if (![0, 6, 8, 9, 18, 19, 20, 22, 23].includes(before.length)) {
    throw new Error('Partial DDL requires reconciliation');
  }
  // Kysely acquires the same lock recursively on this connection.
  const results = await migrateDatabase(connection, provider);
  await requireMigrationLock(connection);
  const after = await readLedger(connection, config.DB_NAME);
  requirePrefix(after, keys.slice(0, end));
  if (after.length !== end) throw new Error('Incomplete migration ledger');
  return results.length;
}

const rehearsalDatabases = [
  'mudra_combined_fresh_test',
  'mudra_combined_identity_test',
  'mudra_combined_config_test',
  'mudra_combined_upgrade_20_test',
  'mudra_combined_upgrade_22_test',
  'mudra_combined_unrecorded_test',
];

// Explicitly restricted to disposable CI. No hosted use or permanent registration.
// Exclusive migration ownership and writer quiescence are still required across phases.
export async function runCombinedMigrationRehearsal(config: Config) {
  if (
    process.env.CI !== 'true' ||
    config.DB_HOST !== '127.0.0.1' ||
    config.DB_USER !== 'mudra_test' ||
    config.DB_PASSWORD !== 'synthetic-test-only' ||
    !rehearsalDatabases.includes(config.DB_NAME)
  ) {
    throw new Error('Combined migration rehearsal requires disposable CI');
  }
  const keys = await combinedDevelopmentKeys();
  const seedKeys = Object.keys(await runtimeConfigMigrations.getMigrations()).sort();
  if (
    keys.length !== 23 ||
    seedKeys.length !== 9 ||
    keys[8] !== seedKey ||
    keys[18] !== retentionKey ||
    keys[19] !== uploadIdempotencyKey ||
    keys[20] !== '0021_custom_theme' ||
    keys[21] !== '0022_theme_preference' ||
    keys[22] !== '0023_background_job'
  ) {
    throw new Error('Unexpected candidate migration keys');
  }
  requirePrefix(seedKeys, keys);
  return withMigrationConnection(config, async (db) => {
    const initial = await readLedger(db, config.DB_NAME);
    requirePrefix(initial, keys);
    if (![0, 6, 8, 9, 18, 19, 20, 22, 23].includes(initial.length)) {
      throw new Error('Partial DDL requires reconciliation');
    }
    // Fail closed before running any phase DDL if a later target table already exists unrecorded.
    const futureTables: ReadonlyArray<readonly [number, string]> = [
      [20, 'custom_theme'],
      [21, 'theme_preference'],
      [22, 'job'],
    ];
    for (const [index, table] of futureTables) {
      if (initial.length <= index) {
        const exists = await sql`SELECT TABLE_NAME FROM information_schema.TABLES
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ${table}`.execute(db);
        if (exists.rows.length !== 0) {
          throw new Error('Unrecorded future schema table requires reconciliation');
        }
      }
    }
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
    if (initial.length < 22) applied += await applyDdl(db, config, keys, 22);
    if (initial.length < 23) applied += await applyDdl(db, config, keys, 23);
    const final = await readLedger(db, config.DB_NAME);
    requirePrefix(final, keys);
    if (final.length !== keys.length) throw new Error('Incomplete combined migration ledger');
    await sql`SELECT id, document_id, scope_digest, operation, key_digest, request_fingerprint,
      result_ref, created_at, expires_at FROM idempotency_record LIMIT 0`.execute(db);
    await sql`SELECT id, user_id, name, name_normalized, base_preset, schema_version, revision,
      tokens, created_at, updated_at FROM custom_theme LIMIT 0`.execute(db);
    await sql`SELECT user_id, mode, preset_id, custom_theme_id, revision, updated_at
      FROM theme_preference LIMIT 0`.execute(db);
    await sql`SELECT id, document_id, type, logical_key, payload, intent_id, state, run_at,
      lease_until, lease_owner, fence, attempt, max_attempts, error_code, created_at, updated_at
      FROM job LIMIT 0`.execute(db);
    return applied;
  });
}
