import assert from 'node:assert/strict';
import { sql } from 'kysely';
import { loadConfig } from '../../src/app/config.js';
import { combinedCandidateProvider } from '../../src/infrastructure/database/combined-migration-candidate.js';
import { draftCandidateProvider } from '../../src/infrastructure/database/draft-migration-candidate.js';
import { migrateDatabase } from '../../src/infrastructure/database/migrations.js';
import {
  requireMigrationLock,
  withMigrationConnection,
} from '../../src/infrastructure/database/migration-connection.js';

const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_HOST, '127.0.0.1');
assert.ok(
  ['mudra_draft_candidate_test', 'mudra_draft_candidate_upgrade_test'].includes(config.DB_NAME),
);
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');

const prefix = await combinedCandidateProvider.getMigrations();
const suffix = await draftCandidateProvider.getMigrations();
assert.equal(Object.keys(prefix).length, 23);
assert.deepEqual(Object.keys(suffix), ['0024_recipient', '0025_radio_group', '0026_field']);
const keys = Object.keys({ ...prefix, ...suffix }).sort();
const provider = {
  async getMigrations() {
    return { ...prefix, ...suffix };
  },
};
await withMigrationConnection(config, async (db) => {
  const ledger = async () =>
    (
      await sql<{
        name: string;
        timestamp: string;
      }>`SELECT name, timestamp FROM kysely_migration ORDER BY name`.execute(db)
    ).rows;
  const before = await ledger();
  assert.ok([23, 26].includes(before.length));
  assert.deepEqual(
    before.map(({ name }) => name),
    keys.slice(0, before.length),
  );
  const tables = await sql<{
    name: string;
  }>`SELECT TABLE_NAME AS name FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('recipient','radio_group','field')`.execute(
    db,
  );
  assert.equal(
    tables.rows.length,
    before.length - 23,
    'Unrecorded draft DDL requires reconciliation',
  );
  assert.equal((await migrateDatabase(db, provider)).length, 26 - before.length);
  await requireMigrationLock(db);
  const after = await ledger();
  assert.deepEqual(
    after.map(({ name }) => name),
    keys,
  );
  assert.deepEqual(after.slice(0, before.length), before);
  assert.equal((await migrateDatabase(db, provider)).length, 0);
});
console.info('WP0404_DRAFT_MIGRATION_CANDIDATE_PASS');
