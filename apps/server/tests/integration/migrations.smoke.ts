import assert from 'node:assert/strict';
import { sql, type MigrationProvider } from 'kysely';
import { loadConfig } from '../../src/app/config.js';
import { createDatabase } from '../../src/infrastructure/database/database.js';
import {
  migrateDatabase,
  reviewedMigrations,
} from '../../src/infrastructure/database/migrations.js';

// Disposable CI database only; never register the synthetic table as domain DDL.
const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_NAME, 'mudra_test');
const db = createDatabase(config);
const provider: MigrationProvider = {
  async getMigrations() {
    return {
      ...(await reviewedMigrations.getMigrations()),
      '9999_synthetic_foundation_probe': {
        async up(connection) {
          await connection.schema
            .createTable('synthetic_migration_probe')
            .addColumn('id', 'integer', (column) => column.primaryKey())
            .execute();
        },
      },
    };
  },
};
try {
  const first = await migrateDatabase(db, provider);
  assert.equal(first.length, 1);
  assert.equal(first[0]?.status, 'Success');
  const second = await migrateDatabase(db, provider);
  assert.equal(second.length, 0);
  await sql`SELECT id FROM synthetic_migration_probe LIMIT 1`.execute(db);
  console.log('MySQL migration application and repeat-run no-op passed');
} finally {
  await db.destroy();
}
