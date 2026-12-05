import { Kysely, MysqlDialect, sql } from 'kysely';
import { createPool } from 'mysql2';
import type { Config } from '../../app/config.js';

// Domain tables enter through reviewed migrations, not startup DDL.
export function createDatabase(config: Config) {
  return new Kysely<Record<string, never>>({
    dialect: new MysqlDialect({
      pool: createPool({
        host: config.DB_HOST,
        port: config.DB_PORT,
        database: config.DB_NAME,
        user: config.DB_USER,
        password: config.DB_PASSWORD,
        timezone: 'Z',
        connectionLimit: 4,
        connectTimeout: 3000,
      }),
    }),
  });
}
export async function checkDatabase(db: ReturnType<typeof createDatabase>) {
  await sql`SELECT 1`.execute(db);
}
