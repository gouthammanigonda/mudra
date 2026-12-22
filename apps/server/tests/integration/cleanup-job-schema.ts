import { Migrator, sql, type Kysely } from 'kysely';
import type { Config } from '../../src/app/config.js';
import {
  requireMigrationLock,
  withMigrationConnection,
} from '../../src/infrastructure/database/migration-connection.js';
import { combinedDevelopmentKeys } from '../../src/infrastructure/database/combined-migration-candidate.js';
import { installBackgroundJobCandidateSchema } from '../../src/infrastructure/database/db-prop-001-migration-candidate.js';

// Reviewed disposable DDL (with DB-04/DB-05 amendments). Absent from the shared migration registry.
export async function installCleanupJobTrialSchema(db: Kysely<unknown>) {
  await installBackgroundJobCandidateSchema(db);
}

// Proposed key only. The separate ledger cannot register or reorder shared migrations.
export const proposedCleanupJobKey = '0023_background_job';

export function requireCleanupJobMigrationTrial(config: Config) {
  if (
    process.env.CI !== 'true' ||
    config.DB_HOST !== '127.0.0.1' ||
    config.DB_USER !== 'mudra_test' ||
    config.DB_PASSWORD !== 'synthetic-test-only' ||
    ![
      'mudra_combined_fresh_test',
      'mudra_combined_identity_test',
      'mudra_combined_config_test',
      'mudra_combined_fresh_restore_test',
    ].includes(config.DB_NAME)
  ) {
    throw new Error('Job migration rehearsal requires disposable CI');
  }
}

export async function rehearseCleanupJobMigration(config: Config) {
  requireCleanupJobMigrationTrial(config);
  const expectedKeys = (await combinedDevelopmentKeys()).slice(0, 20);
  return withMigrationConnection(config, async (db) => {
    const current = await sql<{ name: string }>`SELECT DATABASE() AS name`.execute(db);
    if (current.rows[0]?.name !== config.DB_NAME) throw new Error('Unexpected migration database');
    const prefix = () =>
      sql<{
        name: string;
        timestamp: string;
      }>`SELECT name, timestamp FROM kysely_migration ORDER BY name`.execute(db);
    const baseline = (await prefix()).rows;
    if (
      baseline.length !== 20 ||
      baseline.some(({ name }, index) => name !== expectedKeys[index])
    ) {
      throw new Error('Job migration requires the exact 20-key development prefix');
    }
    const tableExists = async (table: string) => {
      const result = await sql`SELECT TABLE_NAME FROM information_schema.TABLES
        WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=${table} AND TABLE_TYPE='BASE TABLE'`.execute(
        db,
      );
      return result.rows.length === 1;
    };
    const didExist = await tableExists('job');
    const ledgerName = 'bfr02_job_candidate_migration';
    const recorded = async () =>
      (await tableExists(ledgerName))
        ? (
            await sql<{
              name: string;
            }>`SELECT name FROM bfr02_job_candidate_migration ORDER BY name`.execute(db)
          ).rows
        : [];
    const before = await recorded();
    if (
      before.length !== Number(didExist) ||
      (didExist && before[0]?.name !== proposedCleanupJobKey)
    ) {
      throw new Error('Unreconciled job candidate DDL or rehearsal ledger');
    }
    const result = await new Migrator({
      db,
      migrationTableName: ledgerName,
      provider: {
        async getMigrations() {
          return { [proposedCleanupJobKey]: { up: installCleanupJobTrialSchema } };
        },
      },
    }).migrateToLatest();
    if (result.error || result.results?.some(({ status }) => status !== 'Success')) {
      throw new Error('Job migration candidate failed');
    }
    await requireMigrationLock(db);
    const after = await recorded();
    if (
      !(await tableExists('job')) ||
      after.length !== 1 ||
      after[0]?.name !== proposedCleanupJobKey ||
      JSON.stringify((await prefix()).rows) !== JSON.stringify(baseline)
    ) {
      throw new Error('Job migration changed the registered prefix or failed to record the trial');
    }
    return result.results?.length ?? 0;
  });
}
