import { pino } from 'pino';
import { loadConfig } from '../app/config.js';
import { createDatabase } from '../infrastructure/database/database.js';
import { migrateDatabase } from '../infrastructure/database/migrations.js';
import { runCombinedMigrationRehearsal } from '../infrastructure/database/combined-migration-candidate.js';
import { runtimeConfigMigrations } from '../infrastructure/database/runtime-config-migrations.js';

const logger = pino();
const args = process.argv.slice(2);
const includeRuntimeConfig = args.length === 1 && args[0] === '--runtime-config';
const combinedDevelopment =
  args.length === 1 && (args[0] === '--combined-development' || args[0] === '--combined-rehearsal');
const isolatedThemeRehearsal = args.length === 1 && args[0] === '--combined-theme-rehearsal';
if (args.length !== 0 && !includeRuntimeConfig && !combinedDevelopment && !isolatedThemeRehearsal) {
  logger.error('Unsupported migration arguments');
  process.exit(1);
}

// The explicitly registered provider still admits only the reviewed disposable targets.
if (combinedDevelopment || isolatedThemeRehearsal) {
  try {
    const applied = await runCombinedMigrationRehearsal(
      loadConfig(),
      isolatedThemeRehearsal ? 22 : 20,
    );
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
