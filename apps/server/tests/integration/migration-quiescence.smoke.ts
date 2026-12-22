import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { createConnection } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { runCombinedMigrationRehearsal } from '../../src/infrastructure/database/combined-migration-candidate.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { withMigrationConnection } from '../../src/infrastructure/database/migration-connection.js';
import {
  readActive,
  readActiveV2,
} from '../../src/infrastructure/database/runtime-config-repository.js';

const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_identity_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
const db = createDatabase(config);

try {
  if (process.argv[2] === '--after') {
    await assert.rejects(readActive(db, 'advisory'), /Unsupported runtime configuration/);
    assert.equal((await readActiveV2(db, 'advisory')).revision, '2');
    console.info('BFR01_V1_ROLLBACK_DENIAL_PASS');
  } else {
    const user = randomUUID();
    const writer = await createConnection({
      ...databasePoolOptions(config),
      user: 'mudra_writer',
      password: 'synthetic-writer-only',
    });
    try {
      await writer.beginTransaction();
      await writer.execute('INSERT INTO `user` (id,name,email,emailVerified) VALUES (?, ?, ?, 1)', [
        user,
        'Synthetic',
        user + '@example.invalid',
      ]);
      const [ownRows] = await writer.execute('SELECT id FROM `user` WHERE id = ?', [user]);
      assert.deepEqual(ownRows, [{ id: user }]);
      // A migration mutex does not exclude app writers. Drain their connections separately.
      await writer.end();
    } finally {
      writer.destroy();
    }
    const result = await sql`SELECT id FROM \`user\` WHERE id = ${user} FOR UPDATE`.execute(db);
    assert.equal(result.rows.length, 0);
    console.info('BFR01_WRITER_DRAIN_ROLLBACK_PASS');

    await withMigrationConnection(config, async (connection) => {
      await assert.rejects(runCombinedMigrationRehearsal(config), /Migration lock unavailable/);
      const entries = await sql`SELECT name FROM kysely_migration`.execute(connection);
      assert.equal(entries.rows.length, 6);
    });
    console.info('BFR01_COMBINED_MIGRATOR_EXCLUSION_PASS');
  }
} finally {
  await db.destroy();
}
