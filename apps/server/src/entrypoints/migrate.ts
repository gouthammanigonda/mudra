import { pino } from 'pino';
import { loadConfig } from '../app/config.js';
import { createDatabase } from '../infrastructure/database/database.js';
import { migrateDatabase } from '../infrastructure/database/migrations.js';
import { runCombinedMigrationRehearsal } from '../infrastructure/database/combined-migration-candidate.js';
import { runtimeConfigMigrations } from '../infrastructure/database/runtime-config-migrations.js';

const logger = pino();
const args = process.argv.slice(2);
const includeRuntimeConfig = args.length === 1 && args[0] === '--runtime-config';
const combinedRehearsal = args.length === 1 && args[0] === '--combined-rehearsal';
if (args.length !== 0 && !includeRuntimeConfig && !combinedRehearsal) {
  logger.error('Unsupported migration arguments');
  process.exit(1);
}

// Preserve the existing release paths. The combined mode is disposable CI only.
if (combinedRehearsal) {
  try {
    const applied = await runCombinedMigrationRehearsal(loadConfig());
    logger.info({ applied }, 'Combined migration rehearsal completed');
  } catch {
    logger.error('Combined migration rehearsal failed');
    process.exitCode = 1;
  }
} else {
  const db = createDatabase(loadConfig());
  try {
    const results = await migrateDatabase(
      db,
      includeRuntimeConfig ? runtimeConfigMigrations : undefined,
    );
    logger.info(
      { applied: results.filter((entry) => entry.status === 'Success').length },
      'Migration command completed',
    );
  } catch {
    logger.error('Database migration failed');
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
}
