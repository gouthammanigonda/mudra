import assert from 'node:assert/strict';
import { sql } from 'kysely';
import { loadConfig } from '../../src/app/config.js';
import { runCombinedMigrationRehearsal } from '../../src/infrastructure/database/combined-migration-candidate.js';
import { createDatabase } from '../../src/infrastructure/database/database.js';
import {
  themeMigrationKeys,
  themeTableDdl,
} from '../../src/infrastructure/database/theme-table-ddl.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_theme_upgrade_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');

const db = createDatabase(config);
const ledger = async () =>
  (
    await sql<{ name: string; timestamp: string }>`SELECT name, timestamp FROM kysely_migration
      ORDER BY name`.execute(db)
  ).rows;

try {
  assert.equal(await runCombinedMigrationRehearsal(config, 20), 0);
  const baseline = await ledger();
  assert.equal(baseline.length, 20);

  // Simulate interrupted MySQL DDL on an exclusively owned disposable fixture.
  // Only the test resets its empty unacknowledged table; the migrator must not repair.
  await sql.raw(themeTableDdl.customTheme).execute(db);
  await assert.rejects(
    runCombinedMigrationRehearsal(config, 22),
    /Theme DDL requires reconciliation/,
  );
  assert.deepEqual(await ledger(), baseline);
  await sql`DROP TABLE custom_theme`.execute(db);

  assert.equal(await runCombinedMigrationRehearsal(config, 21), 1);
  const first = await ledger();
  assert.deepEqual(first.slice(0, 20), baseline);
  assert.equal(first[20]?.name, themeMigrationKeys[0]);
  await sql.raw(themeTableDdl.preference).execute(db);
  await assert.rejects(
    runCombinedMigrationRehearsal(config, 22),
    /Theme DDL requires reconciliation/,
  );
  assert.deepEqual(await ledger(), first);
  await sql`DROP TABLE theme_preference`.execute(db);
  console.log('THEME_MIGRATION_INTERRUPTED_DDL_FAIL_CLOSED_PASS');

  assert.equal(await runCombinedMigrationRehearsal(config, 22), 1);
  const complete = await ledger();
  assert.deepEqual(complete.slice(0, 21), first);
  assert.deepEqual(
    complete.slice(-2).map(({ name }) => name),
    [...themeMigrationKeys],
  );
  assert.equal(await runCombinedMigrationRehearsal(config, 22), 0);
  assert.deepEqual(await ledger(), complete);
  await assert.rejects(runCombinedMigrationRehearsal(config, 20), /Unexpected migration ledger/);
  assert.deepEqual(await ledger(), complete);
  console.log('THEME_MIGRATION_20_TO_22_REPEAT_PREFIX_REJECTION_PASS');
} finally {
  await db.destroy();
}
