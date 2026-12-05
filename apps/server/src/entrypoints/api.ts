import { pino } from 'pino';
import { loadConfig } from '../app/config.js';
import { createApp } from '../app/createApp.js';
import { checkDatabase, createDatabase } from '../infrastructure/database/database.js';

const logger = pino();
const config = loadConfig();
const db = createDatabase(config);
const server = createApp(() => checkDatabase(db)).listen(config.PORT, '127.0.0.1', () => {
  logger.info('Development API listening');
});
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server.close(() => {
    void db.destroy().catch(() => {
      process.exitCode = 1;
    });
  });
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
