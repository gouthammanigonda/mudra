import { pino } from 'pino';
import { loadConfig } from '../app/config.js';
import { checkDatabase, createDatabase } from '../infrastructure/database/database.js';

// Foundation probe only: no job claim or processing until durable job contracts land.
const logger = pino();
const db = createDatabase(loadConfig());
try {
  await checkDatabase(db);
  logger.info('Worker database connectivity verified; job processing not implemented');
} catch {
  logger.error('Worker database unavailable');
  process.exitCode = 1;
} finally {
  await db.destroy();
}
