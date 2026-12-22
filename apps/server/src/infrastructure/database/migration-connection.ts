import { sql } from 'kysely';
import type { Config } from '../../app/config.js';
import { createDatabase } from './database.js';

export type MigrationConnection = ReturnType<typeof createDatabase>;

// Kysely 0.28.17 MySQL adapter convention. Reverify on dependency upgrades.
const migrationLock = 'ea586330-2c93-47c8-908d-981d9d270f9d';

export async function requireMigrationLock(connection: MigrationConnection) {
  const lock = await sql<{ owned: number | null }>`SELECT
    IS_USED_LOCK(${migrationLock}) = CONNECTION_ID() AS owned`.execute(connection);
  if (lock.rows[0]?.owned !== 1) throw new Error('Migration lock not owned');
}

export async function withMigrationConnection<T>(
  config: Config,
  migrate: (connection: MigrationConnection) => Promise<T>,
) {
  // Own the pool so an uncertain lock or commit never reaches a caller's pool.
  const db = createDatabase(config);
  try {
    return await db.connection().execute(async (connection) => {
      const lock = await sql<{ acquired: number | null }>`SELECT
        GET_LOCK(${migrationLock}, 5) AS acquired`.execute(connection);
      if (lock.rows[0]?.acquired !== 1) throw new Error('Migration lock unavailable');
      let outcome: { ok: true; value: T } | { ok: false; error: unknown };
      try {
        outcome = { ok: true, value: await migrate(connection) };
      } catch (error) {
        outcome = { ok: false, error };
      }
      try {
        const released = await sql<{ released: number | null }>`SELECT
          RELEASE_LOCK(${migrationLock}) AS released`.execute(connection);
        if (released.rows[0]?.released !== 1) throw new Error('Migration lock release uncertain');
      } catch (error) {
        if (!outcome.ok) {
          throw new AggregateError([outcome.error, error], 'Migration failed', { cause: error });
        }
        throw error;
      }
      if (!outcome.ok) throw outcome.error;
      return outcome.value;
    });
  } finally {
    await db.destroy();
  }
}
