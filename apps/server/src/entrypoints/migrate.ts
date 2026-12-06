import { pino } from 'pino';
import { loadConfig } from '../app/config.js';
import { createDatabase } from '../infrastructure/database/database.js';
import { migrateDatabase } from '../infrastructure/database/migrations.js';

const logger = pino();
const db = createDatabase(loadConfig());
try {
  const results = await migrateDatabase(db);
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
