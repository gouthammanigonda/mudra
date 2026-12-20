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
