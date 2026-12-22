import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyMigrationReadback } from './migration-readback.mjs';

const identity = ['0001_identity_user', '0002_identity_account', '0003_identity_session',
  '0004_identity_verification', '0005_rate_limit_counter', '0006_identity_token_gate'];
const tables = ['user', 'account', 'session', 'verification', 'rate_limit_counter', 'identity_token_gate',
  'kysely_migration', 'kysely_migration_lock'].map(name => ({ name, engine: 'InnoDB', kind: 'BASE TABLE' }));
const config = [...identity, '0007_runtime_product_config', '0008_runtime_product_config_history', '0009_runtime_product_config_v1_seed'];
const configTables = [...tables, ...['runtime_product_config', 'runtime_product_config_history'].map(name => ({ name, engine: 'InnoDB', kind: 'BASE TABLE' }))];

test('recognizes only exact known identity and configuration baselines', () => {
  assert.equal(classifyMigrationReadback([], []), 'empty');
  assert.equal(classifyMigrationReadback(identity, tables), 'identity');
  assert.equal(classifyMigrationReadback(config, configTables), 'configuration');
  assert.equal(classifyMigrationReadback(config.slice(0, 8), configTables), 'ledger-review-required');
  assert.equal(classifyMigrationReadback([...identity.slice(0, 5), '0006_unexpected'], tables), 'ledger-review-required');
  assert.equal(classifyMigrationReadback([...identity].reverse(), tables), 'ledger-review-required');
  assert.equal(classifyMigrationReadback([...identity.slice(0, 5), identity[4]], tables), 'ledger-review-required');
});
test('refuses unrecorded, missing, extra, renamed and incompatible schema objects', () => {
  assert.equal(classifyMigrationReadback([], tables), 'schema-review-required');
  assert.equal(classifyMigrationReadback(identity, tables.slice(1)), 'schema-review-required');
  assert.equal(classifyMigrationReadback(identity, [...tables, { ...tables[0], name: 'unexpected' }]), 'schema-review-required');
  assert.equal(classifyMigrationReadback(identity, [...tables.slice(1), { ...tables[0], name: 'renamed' }]), 'schema-review-required');
  assert.equal(classifyMigrationReadback(identity, [...tables.slice(1), { ...tables[0], engine: 'MyISAM' }]), 'schema-review-required');
  assert.equal(classifyMigrationReadback(identity, [...tables.slice(1), { ...tables[0], kind: 'VIEW' }]), 'schema-review-required');
});

const registered23 = [
  ...config,
  '0010_identity_delete_challenge',
  '0011_document',
  '0012_storage_object',
  '0013_upload_reservation',
  '0014_document_file',
  '0015_document_page',
  '0016_identity_delete_fence',
  '0017_retention_history_check',
  '0018_document_retention_pins',
  '0019_retention_config_v2_data',
  '0020_upload_idempotency_record',
  '0021_custom_theme',
  '0022_theme_preference',
  '0023_background_job',
];
const registered23Tables = [
  ...configTables,
  ...[
    'identity_delete_challenge',
    'document',
    'storage_object',
    'upload_reservation',
    'document_file',
    'document_page',
    'identity_delete_fence',
    'idempotency_record',
    'custom_theme',
    'theme_preference',
    'job',
  ].map(name => ({ name, engine: 'InnoDB', kind: 'BASE TABLE' })),
];

test('recognizes exact 23-key development baseline and rejects ledger or job schema drift', () => {
  assert.equal(classifyMigrationReadback(registered23, registered23Tables), 'background-job-development');
  assert.equal(classifyMigrationReadback(registered23.slice(0, 21), registered23Tables), 'ledger-review-required');
  assert.equal(classifyMigrationReadback([...registered23, '0024_unexpected'], registered23Tables), 'ledger-review-required');
  assert.equal(classifyMigrationReadback([...registered23.slice(0, 22), '0023_other'], registered23Tables), 'ledger-review-required');
  assert.equal(
    classifyMigrationReadback(
      [...registered23.slice(0, 20), '0022_theme_preference', '0021_custom_theme', '0023_background_job'],
      registered23Tables,
    ),
    'ledger-review-required',
  );
  assert.equal(
    classifyMigrationReadback([...registered23.slice(0, 22), '0022_theme_preference'], registered23Tables),
    'ledger-review-required',
  );
  assert.equal(classifyMigrationReadback(registered23.slice(0, 20), registered23Tables), 'schema-review-required');
  assert.equal(
    classifyMigrationReadback(registered23, registered23Tables.filter(row => row.name !== 'job')),
    'schema-review-required',
  );
  assert.equal(
    classifyMigrationReadback(registered23, [...registered23Tables, { name: 'unexpected', engine: 'InnoDB', kind: 'BASE TABLE' }]),
    'schema-review-required',
  );
  assert.equal(
    classifyMigrationReadback(
      registered23,
      registered23Tables.map(row => (row.name === 'job' ? { ...row, engine: 'MyISAM' } : row)),
    ),
    'schema-review-required',
  );
  assert.equal(
    classifyMigrationReadback(
      registered23,
      registered23Tables.map(row => (row.name === 'job' ? { ...row, kind: 'VIEW' } : row)),
    ),
    'schema-review-required',
  );
});
