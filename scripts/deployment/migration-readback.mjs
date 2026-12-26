// BFR-01 review snapshot, not a provider or a migration command. No DDL/DML.
// Run through the existing reviewed container/runtime using stdin; no secrets in output.
import { createHash } from 'node:crypto';

const allocation = Object.freeze([
  ['0001_identity_user', 'user'],
  ['0002_identity_account', 'account'],
  ['0003_identity_session', 'session'],
  ['0004_identity_verification', 'verification'],
  ['0005_rate_limit_counter', 'rate_limit_counter'],
  ['0006_identity_token_gate', 'identity_token_gate'],
  ['0007_runtime_product_config', 'runtime_product_config'],
  ['0008_runtime_product_config_history', 'runtime_product_config_history'],
  ['0009_runtime_product_config_v1_seed'],
  ['0010_identity_delete_challenge', 'identity_delete_challenge'],
  ['0011_document', 'document'],
  ['0012_storage_object', 'storage_object'],
  ['0013_upload_reservation', 'upload_reservation'],
  ['0014_document_file', 'document_file'],
  ['0015_document_page', 'document_page'],
  ['0016_identity_delete_fence', 'identity_delete_fence'],
  ['0017_retention_history_check'],
  ['0018_document_retention_pins'],
  ['0019_retention_config_v2_data'],
  ['0020_upload_idempotency_record', 'idempotency_record'],
  ['0021_custom_theme', 'custom_theme'],
  ['0022_theme_preference', 'theme_preference'],
  ['0023_background_job', 'job'],
]);
const baselines = new Map([
  [0, 'empty'],
  [6, 'identity'],
  [9, 'configuration'],
  [20, 'combined-disposable'],
  [22, 'theme-disposable'],
  [23, 'background-job-development'],
]);
const expectedKeys = allocation.map(([key]) => key);
const tablesFor = (count) => count === 0 ? [] : [
  'kysely_migration', 'kysely_migration_lock', ...allocation.slice(0, count).flatMap(([, table]) => table ? [table] : []),
].sort();

export function classifyMigrationReadback(keys, tables) {
  if (!Array.isArray(keys) || !Array.isArray(tables) || !baselines.has(keys.length) ||
      keys.some((key, i) => key !== expectedKeys[i])) return 'ledger-review-required';
  const expected = tablesFor(keys.length);
  const actual = tables.map(row => row.name).sort();
  if (actual.length !== expected.length || actual.some((name, i) => name !== expected[i]) ||
      tables.some(row => row.engine !== 'InnoDB' || row.kind !== 'BASE TABLE')) return 'schema-review-required';
  return baselines.get(keys.length);
}

const metadataQueries = [
  `SELECT TABLE_NAME, ENGINE, TABLE_TYPE, TABLE_COLLATION FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() ORDER BY BINARY TABLE_NAME`,
  `SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT,
    EXTRA, CHARACTER_SET_NAME, COLLATION_NAME, GENERATION_EXPRESSION FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() ORDER BY BINARY TABLE_NAME, ORDINAL_POSITION`,
  `SELECT TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX, NON_UNIQUE, COLUMN_NAME, COLLATION, SUB_PART,
    INDEX_TYPE, IS_VISIBLE, EXPRESSION FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() ORDER BY BINARY TABLE_NAME, BINARY INDEX_NAME, SEQ_IN_INDEX`,
  `SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE, ENFORCED FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE() ORDER BY BINARY TABLE_NAME, BINARY CONSTRAINT_NAME`,
  `SELECT TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION, COLUMN_NAME, POSITION_IN_UNIQUE_CONSTRAINT,
    CASE WHEN REFERENCED_TABLE_SCHEMA IS NULL THEN NULL WHEN REFERENCED_TABLE_SCHEMA = DATABASE()
      THEN 'local' ELSE 'external' END AS referenced_scope, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
    FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE()
    ORDER BY BINARY TABLE_NAME, BINARY CONSTRAINT_NAME, ORDINAL_POSITION`,
  `SELECT TABLE_NAME, CONSTRAINT_NAME, UNIQUE_CONSTRAINT_NAME, MATCH_OPTION, UPDATE_RULE, DELETE_RULE
    FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()
    ORDER BY BINARY TABLE_NAME, BINARY CONSTRAINT_NAME`,
  `SELECT CONSTRAINT_NAME, CHECK_CLAUSE FROM information_schema.CHECK_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE() ORDER BY BINARY CONSTRAINT_NAME`,
];

export async function readMigrationEvidence(connection, expectedDatabase) {
  const query = async (statement) => (await connection.query({ sql: statement, timeout: 5000 }))[0];
  await query('START TRANSACTION READ ONLY');
  try {
    const [target] = await query('SELECT DATABASE() AS name');
    if (!expectedDatabase || target?.name !== expectedDatabase) throw new Error('Target mismatch');
    const tables = await query(`SELECT TABLE_NAME AS name, ENGINE AS engine, TABLE_TYPE AS kind
      FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY BINARY TABLE_NAME`);
    const keys = tables.some(row => row.name === 'kysely_migration')
      ? (await query('SELECT name FROM kysely_migration ORDER BY BINARY name')).map(row => row.name) : [];
    const classification = classifyMigrationReadback(keys, tables);
    const metadata = [];
    for (const sql of metadataQueries) metadata.push(await query(sql));
    const cipher = await query("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
    const schemaSha256 = createHash('sha256').update(JSON.stringify(metadata)).digest('hex');
    // No raw tables, schema definitions, account, host, or grant text in evidence.
    // A known prefix is not schema equivalence or migration approval.
    return { version: 1, classification, ledgerCount: keys.length, ledgerSha256: createHash('sha256').update(JSON.stringify(keys)).digest('hex'),
      schemaSha256, tlsActive: Boolean(cipher[0]?.Value), migrationAuthorized: false };
  } finally {
    await connection.rollback();
  }
}

if (process.argv[1] === '-' && process.argv[2] === '--bfr01-readback') {
  // Relative imports are resolved from /app in the existing service container,
  // or apps/server in the existing disposable CI build. Uses pinned DB config.
  let pool;
  let connection;
  try {
    const { createPool } = await import('mysql2/promise');
    const { loadConfig } = await import('./dist/app/config.js');
    const { databasePoolOptions } = await import('./dist/infrastructure/database/database.js');
    const config = loadConfig();
    pool = createPool(databasePoolOptions(config));
    connection = await pool.getConnection();
    const result = await readMigrationEvidence(connection, config.DB_NAME);
    console.log(JSON.stringify(result));
    if (result.classification.endsWith('review-required')) process.exitCode = 1;
  } catch {
    console.error('BFR01_READBACK_FAILED');
    process.exitCode = 1;
  } finally {
    connection?.destroy();
    try { await pool?.end(); } catch {
      console.error('BFR01_READBACK_FAILED');
      process.exitCode = 1;
    }
  }
}
