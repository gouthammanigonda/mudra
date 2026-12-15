import { pino } from 'pino';
import { loadConfig } from '../app/config.js';
import { createDatabase } from '../infrastructure/database/database.js';
import { migrateDatabase } from '../infrastructure/database/migrations.js';
import { runtimeConfigMigrations } from '../infrastructure/database/runtime-config-migrations.js';

const logger = pino();
const args = process.argv.slice(2);
const includeRuntimeConfig = args.length === 1 && args[0] === '--runtime-config';
if (args.length !== 0 && !includeRuntimeConfig) {
  logger.error('Unsupported migration arguments');
  process.exit(1);
}

// Keep the identity-only release unchanged until a controlled configuration migration is approved.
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
