import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Kysely, MysqlDialect, sql } from 'kysely';
import { createPool, type PoolOptions } from 'mysql2';
import { validateDatabaseTransport, type Config } from '../../app/config.js';

export function databasePoolOptions(config: Config): PoolOptions {
  validateDatabaseTransport(config);
  let ca: string | undefined;
  if (config.DB_TLS_CA_FILE !== undefined) {
    try {
      // Trust a single provisioned CA, never a certificate downloaded from an unverified peer.
      const certificate = new X509Certificate(readFileSync(config.DB_TLS_CA_FILE));
      if (!certificate.ca) throw new Error('Not a CA certificate');
      ca = certificate.toString();
    } catch {
      throw new Error('Invalid database CA certificate');
    }
  }
  return {
    host: config.DB_HOST,
    port: config.DB_PORT,
    database: config.DB_NAME,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    timezone: 'Z',
    connectionLimit: 4,
    connectTimeout: 3000,
    ...(ca
      ? {
          ssl: {
            ca,
            rejectUnauthorized: true,
            verifyIdentity: true,
            minVersion: 'TLSv1.2',
          },
        }
      : {}),
  };
}

// Domain tables enter through reviewed migrations, not startup DDL.
export function createDatabase(config: Config) {
  return new Kysely<Record<string, never>>({
    dialect: new MysqlDialect({
      pool: createPool(databasePoolOptions(config)),
    }),
  });
}
export async function checkDatabase(db: ReturnType<typeof createDatabase>) {
  await sql`SELECT 1`.execute(db);
}
