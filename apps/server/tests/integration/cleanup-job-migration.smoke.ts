import assert from 'node:assert/strict';
import { sql } from 'kysely';
import { loadConfig } from '../../src/app/config.js';
import { createDatabase } from '../../src/infrastructure/database/database.js';
import {
  rehearseCleanupJobMigration,
  requireCleanupJobMigrationTrial,
} from './cleanup-job-schema.js';

const config = loadConfig();
requireCleanupJobMigrationTrial(config);
const db = createDatabase(config);
try {
  await assert.rejects(
    rehearseCleanupJobMigration({ ...config, DB_NAME: 'mudra_test' }),
    /disposable/,
  );
  if (config.DB_NAME === 'mudra_combined_fresh_restore_test') {
    // Create an unrecorded table on the disposable target to model interruption after DDL.
    await sql`CREATE TABLE job (id INT PRIMARY KEY)`.execute(db);
    await assert.rejects(rehearseCleanupJobMigration(config), /Unreconciled/);
    const unrecorded = await sql`SHOW COLUMNS FROM job`.execute(db);
    assert.equal(unrecorded.rows.length, 1);
    console.info('BFR02_JOB_CANDIDATE_UNRECORDED_DDL_DENIAL_PASS');
  } else {
    assert.equal(await rehearseCleanupJobMigration(config), 1);
    assert.equal(await rehearseCleanupJobMigration(config), 0);
    console.info('BFR02_JOB_CANDIDATE_UPGRADE_REPEAT_PASS');
  }
} finally {
  await db.destroy();
}
