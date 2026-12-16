import { sql, type Transaction } from 'kysely';
import type { Config } from '../../app/config.js';
import {
  limitsSchemaVersion,
  sameLimits,
  seedLimits,
} from '../../domains/runtime-config/limits.js';
import {
  samePolicyV2,
  upgradeQuotaPolicyV1,
} from '../../domains/runtime-config/retention-policy.js';
import { createDatabase } from './database.js';
import { backfillLegacyRetentionPins } from './retention-document-backfill.js';
import { upgradeRetentionConfigData } from './retention-config-upgrade.js';
import { decodeVersionedHistory } from './runtime-config-history.js';
import { readActive, readActiveV2 } from './runtime-config-repository.js';

type Db = ReturnType<typeof createDatabase>;
type Tx = Transaction<Record<string, never>>;
export type AtomicConfigStep = 'seed-v1' | 'retention-v2';

// Kysely 0.28.17 MySQL adapter convention. Reverify on dependency upgrades.
// Candidate only: no CLI registration or automatic startup use.
const migrationLock = 'ea586330-2c93-47c8-908d-981d9d270f9d';
const seedPredecessors = [
  '0001_identity_user',
  '0002_identity_account',
  '0003_identity_session',
  '0004_identity_verification',
  '0005_rate_limit_counter',
  '0006_identity_token_gate',
  '0007_runtime_product_config',
  '0008_runtime_product_config_history',
] as const;
const seedKey = '0009_runtime_product_config_v1_seed';
const retentionPredecessors = [
  ...seedPredecessors,
  seedKey,
  '0010_identity_delete_challenge',
  '0011_document',
  '0012_storage_object',
  '0013_upload_reservation',
  '0014_document_file',
  '0015_document_page',
  '0016_identity_delete_fence',
  '0017_retention_history_check',
  '0018_document_retention_pins',
] as const;
const retentionKey = '0019_retention_config_v2_data';

function sameLedger(actual: string[], expected: readonly string[]) {
  return actual.length === expected.length && actual.every((name, i) => name === expected[i]);
}

async function ledger(db: Db) {
  const result = await sql<{ name: string }>`SELECT name FROM kysely_migration
    ORDER BY name`.execute(db);
  return result.rows.map(({ name }) => name);
}

async function verifyTarget(db: Db, databaseName: string, step: AtomicConfigStep) {
  const target = await sql<{ name: string }>`SELECT DATABASE() AS name`.execute(db);
  if (target.rows[0]?.name !== databaseName) throw new Error('Unexpected migration database');
  const tables = ['runtime_product_config', 'runtime_product_config_history', 'kysely_migration'];
  if (step === 'retention-v2') tables.push('document');
  const engines = await sql<{ name: string; engine: string }>`SELECT
    TABLE_NAME AS name, ENGINE AS engine FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (${sql.join(tables)})`.execute(db);
  if (
    engines.rows.length !== tables.length ||
    engines.rows.some(({ name, engine }) => !tables.includes(name) || engine !== 'InnoDB')
  ) {
    throw new Error('Unexpected migration storage engine or missing table');
  }
  const constraints = await sql<{ table_name: string; name: string; enforced: string }>`SELECT
    TABLE_NAME AS table_name, CONSTRAINT_NAME AS name, ENFORCED AS enforced
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (${sql.join(tables)})`.execute(db);
  const required = [
    ['runtime_product_config', 'PRIMARY'],
    ['runtime_product_config', 'chk_runtime_config_singleton'],
    ['runtime_product_config', 'chk_runtime_config_version'],
    ['runtime_product_config', 'chk_runtime_config_object'],
    ['runtime_product_config_history', 'PRIMARY'],
    ['runtime_product_config_history', 'chk_runtime_history_version'],
    ['runtime_product_config_history', 'chk_runtime_history_shape'],
    ['kysely_migration', 'PRIMARY'],
  ];
  if (step === 'retention-v2') required.push(['document', 'chk_document_retention_pin']);
  if (
    required.some(
      ([table, name]) =>
        !constraints.rows.some(
          (row) => row.table_name === table && row.name === name && row.enforced === 'YES',
        ),
    )
  ) {
    throw new Error('Missing migration constraint');
  }
}

async function seedV1(tx: Tx) {
  const seed = JSON.stringify(seedLimits);
  // Same immutable seed and audit statements as the existing 0009 callback.
  await sql`INSERT INTO runtime_product_config
    (id, schema_version, revision, limits_json, updated_at)
    VALUES (1, ${limitsSchemaVersion}, 1, ${seed}, UTC_TIMESTAMP(3))`.execute(tx);
  await sql`INSERT INTO runtime_product_config_history
    (revision, schema_version, actor_user_id, changed_at, previous_limits_json, new_limits_json)
    SELECT revision, schema_version, NULL, updated_at, NULL, limits_json
    FROM runtime_product_config WHERE id = 1`.execute(tx);
}

// Immediate completion readback only, under write quiescence. Later operator
// changes need the full combined provider's compatible baseline verification.
async function verifyCompleted(tx: Tx, step: AtomicConfigStep) {
  const history = await sql<Parameters<typeof decodeVersionedHistory>[0]>`SELECT
    CAST(revision AS CHAR) AS revision, schema_version, actor_user_id,
    CONCAT(LEFT(DATE_FORMAT(changed_at, '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z') AS changed_at,
    previous_limits_json IS NULL AS previous_is_null,
    CASE WHEN JSON_STORAGE_SIZE(previous_limits_json) <= 1024 THEN previous_limits_json END AS previous_limits,
    CASE WHEN JSON_STORAGE_SIZE(new_limits_json) <= 1024 THEN new_limits_json END AS new_limits
    FROM runtime_product_config_history ORDER BY revision DESC LIMIT 1 FOR UPDATE`.execute(tx);
  const row = history.rows[0];
  if (!row) throw new Error('Missing migration audit');
  const entry = decodeVersionedHistory(row);
  if (step === 'seed-v1') {
    const active = await readActive(tx, 'update');
    if (
      active.revision !== '1' ||
      entry.revision !== '1' ||
      entry.schemaVersion !== 1 ||
      !sameLimits(active.limits, seedLimits)
    ) {
      throw new Error('Seed completion requires reconciliation');
    }
  } else {
    const active = await readActiveV2(tx, 'update');
    if (
      entry.revision !== active.revision ||
      entry.schemaVersion !== 2 ||
      entry.previousSchemaVersion !== 1 ||
      entry.actorUserId !== null ||
      entry.previousLimits === null ||
      !samePolicyV2(active.limits, upgradeQuotaPolicyV1(entry.previousLimits))
    ) {
      throw new Error('Retention completion requires reconciliation');
    }
    const invalid = await sql<{ invalid: number }>`SELECT COUNT(*) AS invalid
      FROM document WHERE
      (status IN ('DRAFT','COMPLETED','CANCELLED','EXPIRED','FINALIZATION_FAILED')
       OR (status = 'FINALIZING' AND first_failed_at IS NOT NULL))
      AND (retention_config_revision IS NULL OR retention_days IS NULL OR purge_at IS NULL)`.execute(
      tx,
    );
    if (Number(invalid.rows[0]?.invalid) !== 0)
      throw new Error('Retention pins require reconciliation');
  }
}

// Caller must have stopped incompatible writers and excluded old migrators.
// Own a dedicated pool, destroy it even on uncertain commit or lock release.
// Do not retry internally. No arbitrary callback, DDL or network I/O.
export async function runAtomicConfigDataMigration(config: Config, step: AtomicConfigStep) {
  if (step !== 'seed-v1' && step !== 'retention-v2') throw new Error('Unknown atomic migration');
  const before = step === 'seed-v1' ? seedPredecessors : retentionPredecessors;
  const key = step === 'seed-v1' ? seedKey : retentionKey;
  const after = [...before, key];
  const db = createDatabase(config);
  try {
    return await db.connection().execute(async (connection) => {
      const lock = await sql<{ acquired: number | null }>`SELECT
        GET_LOCK(${migrationLock}, 5) AS acquired`.execute(connection);
      if (lock.rows[0]?.acquired !== 1) throw new Error('Migration lock unavailable');
      let outcome:
        | { ok: true; value: 'applied' | 'already-complete' }
        | { ok: false; error: unknown };
      try {
        await verifyTarget(connection, config.DB_NAME, step);
        const value = await connection.transaction().execute(async (tx) => {
          const actual = await ledger(tx);
          if (sameLedger(actual, after)) {
            await verifyCompleted(tx, step);
            return 'already-complete' as const;
          }
          if (!sameLedger(actual, before))
            throw new Error('Unexpected migration predecessor ledger');
          if (step === 'seed-v1') {
            await seedV1(tx);
          } else {
            await backfillLegacyRetentionPins(tx);
            await upgradeRetentionConfigData(tx);
          }
          await verifyCompleted(tx, step);
          await sql`INSERT INTO kysely_migration (name, timestamp)
            VALUES (${key}, ${new Date().toISOString()})`.execute(tx);
          return 'applied' as const;
        });
        outcome = { ok: true, value };
      } catch (error) {
        outcome = { ok: false, error };
      }
      try {
        const released = await sql<{ released: number | null }>`SELECT
          RELEASE_LOCK(${migrationLock}) AS released`.execute(connection);
        if (released.rows[0]?.released !== 1) throw new Error('Migration lock release uncertain');
      } catch (error) {
        if (!outcome.ok) {
          throw new AggregateError([outcome.error, error], 'Migration failed', { cause: error });
        }
        throw error;
      }
      if (!outcome.ok) throw outcome.error;
      return outcome.value;
    });
  } finally {
    await db.destroy();
  }
}
