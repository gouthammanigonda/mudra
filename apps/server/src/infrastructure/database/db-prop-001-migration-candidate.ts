import { Migrator, sql, type Kysely } from 'kysely';
import type { Config } from '../../app/config.js';
import { combinedDevelopmentKeys } from './combined-migration-candidate.js';
import { requireMigrationLock, withMigrationConnection } from './migration-connection.js';

// Conditional DB-PROP-001 v0.1 candidate allocations only.
// These keys remain outside combined-migration-candidate.ts until permanent registration is approved.
export const proposedDbProp001Keys = [
  '0021_custom_theme',
  '0022_theme_preference',
  '0023_background_job',
] as const;

export const dbProp001LedgerName = 'db_prop_001_candidate_migration';

// Exact reviewed THEME-DB v0.1 DDL reconciled from PR #111 (31a729ee).
export const dbProp001ThemeTableDdl = {
  customTheme: `CREATE TABLE custom_theme (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    user_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
    name VARCHAR(40) NOT NULL,
    name_normalized VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
    base_preset VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    schema_version INT UNSIGNED NOT NULL,
    revision BIGINT UNSIGNED NOT NULL,
    tokens JSON NOT NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    UNIQUE KEY theme_user_id_uk (user_id, id),
    UNIQUE KEY theme_user_name_uk (user_id, name_normalized),
    CONSTRAINT theme_user_fk FOREIGN KEY (user_id) REFERENCES \`user\` (id)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CHECK (base_preset IN ('Light','Dark','Voltage','Ultraviolet','Afterglow')),
    CHECK (schema_version = 1 AND revision > 0),
    CHECK (JSON_TYPE(tokens) = 'OBJECT')
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
  preference: `CREATE TABLE theme_preference (
    user_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL PRIMARY KEY,
    mode VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    preset_id VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL,
    custom_theme_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    revision BIGINT UNSIGNED NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    CONSTRAINT theme_preference_user_fk FOREIGN KEY (user_id) REFERENCES \`user\` (id)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT theme_preference_custom_fk FOREIGN KEY (user_id, custom_theme_id)
      REFERENCES custom_theme (user_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CHECK (revision > 0),
    CHECK (
      (mode = 'SYSTEM' AND preset_id IS NULL AND custom_theme_id IS NULL)
      OR (mode = 'PRESET' AND preset_id IS NOT NULL
        AND preset_id IN ('Light','Dark','Voltage','Ultraviolet','Afterglow')
        AND custom_theme_id IS NULL)
      OR (mode = 'CUSTOM' AND preset_id IS NULL AND custom_theme_id IS NOT NULL)
    )
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
} as const;

// Shared 0023_background_job DDL implementing DB-03, DB-04 (indexed STORED intent_id)
// and DB-05 (SQL-mode-independent canonical lowercase RFC 4122 UUIDv4 JSON validation).
export async function installBackgroundJobCandidateSchema(db: Kysely<unknown>) {
  await sql`CREATE TABLE job (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 document_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 type VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 logical_key VARCHAR(191) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 payload JSON NOT NULL,
 intent_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin
   GENERATED ALWAYS AS (
     CASE
       WHEN type = _ascii'ORIGINAL_SETTLEMENT'
         AND JSON_TYPE(JSON_EXTRACT(payload, '$.intentId')) = 'STRING'
         AND CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(payload, '$.intentId'))) = 36
         AND OCTET_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(payload, '$.intentId'))) = 36
       THEN CAST(JSON_UNQUOTE(JSON_EXTRACT(payload, '$.intentId')) AS CHAR(36) CHARACTER SET ascii)
       ELSE NULL
     END
   ) STORED,
 state VARCHAR(24) NOT NULL, run_at DATETIME(3) NOT NULL,
 lease_until DATETIME(3) NULL, lease_owner VARCHAR(80) NULL,
 fence BIGINT UNSIGNED NOT NULL, attempt INT UNSIGNED NOT NULL, max_attempts INT UNSIGNED NOT NULL,
 error_code VARCHAR(80) NULL, created_at DATETIME(3) NOT NULL, updated_at DATETIME(3) NOT NULL,
 INDEX job_due_idx (state,run_at,id), INDEX job_lease_idx (state,lease_until,id),
 INDEX job_document_idx (document_id,state), INDEX job_type_intent_idx (type,intent_id,id),
 CONSTRAINT chk_job_intent_uuid CHECK (
   (type <> _ascii'ORIGINAL_SETTLEMENT' AND intent_id IS NULL)
   OR (
     type = _ascii'ORIGINAL_SETTLEMENT'
     AND JSON_TYPE(JSON_EXTRACT(payload, '$.intentId')) = 'STRING'
     AND CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(payload, '$.intentId'))) = 36
     AND OCTET_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(payload, '$.intentId'))) = 36
     AND intent_id IS NOT NULL
     AND REGEXP_LIKE(
       JSON_UNQUOTE(JSON_EXTRACT(payload, '$.intentId')),
       '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
       'c'
     )
   )
 ),
 FOREIGN KEY (document_id) REFERENCES document(id)
 ) ENGINE=InnoDB`.execute(db);
}

const allowedCandidateDatabases = [
  'mudra_db_prop_001_fresh_test',
  'mudra_db_prop_001_upgrade_6_test',
  'mudra_db_prop_001_upgrade_9_test',
  'mudra_db_prop_001_test',
  'mudra_db_prop_001_partial_test',
  'mudra_db_prop_001_restore_test',
] as const;

export function requireDbProp001Trial(config: Config) {
  if (
    process.env.CI !== 'true' ||
    config.DB_HOST !== '127.0.0.1' ||
    config.DB_USER !== 'mudra_test' ||
    config.DB_PASSWORD !== 'synthetic-test-only' ||
    !(allowedCandidateDatabases as readonly string[]).includes(config.DB_NAME)
  ) {
    throw new Error('DB-PROP-001 candidate rehearsal requires disposable CI');
  }
}

const keyTablePairs = [
  ['0021_custom_theme', 'custom_theme'],
  ['0022_theme_preference', 'theme_preference'],
  ['0023_background_job', 'job'],
] as const;

export async function rehearseDbProp001Migrations(
  config: Config,
  options: { stopAfter?: '0022_theme_preference' | '0023_background_job' } = {},
) {
  requireDbProp001Trial(config);
  const expectedPrefix = (await combinedDevelopmentKeys()).slice(0, 20);
  const stopAfter = options.stopAfter ?? '0023_background_job';
  const targetKeys =
    stopAfter === '0022_theme_preference'
      ? proposedDbProp001Keys.slice(0, 2)
      : proposedDbProp001Keys;

  return withMigrationConnection(config, async (db) => {
    const current = await sql<{ name: string }>`SELECT DATABASE() AS name`.execute(db);
    if (current.rows[0]?.name !== config.DB_NAME) throw new Error('Unexpected migration database');

    const readPrefix = () =>
      sql<{
        name: string;
        timestamp: string;
      }>`SELECT name, timestamp FROM kysely_migration ORDER BY name`.execute(db);
    const baseline = (await readPrefix()).rows;
    if (
      baseline.length !== 20 ||
      baseline.some(({ name }, index) => name !== expectedPrefix[index])
    ) {
      throw new Error('DB-PROP-001 candidate requires the exact 20-key development prefix');
    }

    const tableExists = async (table: string) => {
      const result = await sql`SELECT TABLE_NAME FROM information_schema.TABLES
        WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=${table} AND TABLE_TYPE='BASE TABLE'`.execute(
        db,
      );
      return result.rows.length === 1;
    };

    const readLedger = async () =>
      (await tableExists(dbProp001LedgerName))
        ? (
            await sql<{
              name: string;
            }>`SELECT name FROM ${sql.table(dbProp001LedgerName)} ORDER BY name`.execute(db)
          ).rows.map((row) => row.name)
        : [];

    const before = await readLedger();
    if (before.length > keyTablePairs.length) {
      throw new Error('Unexpected extra entries in DB-PROP-001 candidate ledger');
    }
    // Fail closed if the candidate ledger and physical tables disagree (e.g. interrupted DDL).
    for (let i = 0; i < keyTablePairs.length; i++) {
      const [key, table] = keyTablePairs[i]!;
      const inLedger = before.includes(key);
      const exists = await tableExists(table);
      if (inLedger !== exists) {
        throw new Error('Unreconciled DB-PROP-001 candidate DDL or ledger');
      }
      if (before[i] !== undefined && before[i] !== key) {
        throw new Error('Unexpected DB-PROP-001 candidate ledger order');
      }
    }

    const allMigrations = {
      '0021_custom_theme': {
        up: async (conn: Kysely<unknown>) => {
          await sql.raw(dbProp001ThemeTableDdl.customTheme).execute(conn);
        },
      },
      '0022_theme_preference': {
        up: async (conn: Kysely<unknown>) => {
          await sql.raw(dbProp001ThemeTableDdl.preference).execute(conn);
        },
      },
      '0023_background_job': { up: installBackgroundJobCandidateSchema },
    };
    const selected = Object.fromEntries(targetKeys.map((key) => [key, allMigrations[key]]));

    const result = await new Migrator({
      db,
      migrationTableName: dbProp001LedgerName,
      provider: {
        async getMigrations() {
          return selected;
        },
      },
    }).migrateToLatest();
    if (result.error || result.results?.some(({ status }) => status !== 'Success')) {
      throw new Error('DB-PROP-001 candidate migration failed');
    }
    await requireMigrationLock(db);

    const after = await readLedger();
    if (
      after.length < targetKeys.length ||
      targetKeys.some((key, index) => after[index] !== key) ||
      JSON.stringify((await readPrefix()).rows) !== JSON.stringify(baseline)
    ) {
      throw new Error('DB-PROP-001 candidate modified registered prefix or ledger is incomplete');
    }
    for (const key of targetKeys) {
      const pair = keyTablePairs.find(([k]) => k === key)!;
      if (!(await tableExists(pair[1]))) {
        throw new Error('Expected candidate table missing after migration');
      }
    }
    return result.results?.length ?? 0;
  });
}
