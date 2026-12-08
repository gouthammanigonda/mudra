import { createHash } from 'node:crypto';
import type { Pool, PoolConnection } from 'mysql2';
import type { RowDataPacket } from 'mysql2/promise';
import { Kysely, MysqlDialect } from 'kysely';

export async function withPinnedIdentityConnection<T>(
  pool: Pool,
  work: (scope: {
    connection: ReturnType<PoolConnection['promise']>;
    db: Kysely<Record<string, never>>;
    lock: (scope: string, busyMessage?: string) => Promise<void>;
  }) => Promise<T>,
): Promise<T> {
  const raw = await new Promise<PoolConnection>((resolve, reject) => {
    pool.getConnection((error, connection) => (error ? reject(error) : resolve(connection)));
  });
  const connection = raw.promise();
  // The lock and every adapter write must stay on the same physical connection.
  const pinned = new Proxy(raw, {
    get(target, property) {
      if (property === 'release') return () => {};
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const db = new Kysely<Record<string, never>>({
    dialect: new MysqlDialect({
      pool: {
        getConnection(callback) {
          callback(null, pinned);
        },
        end(callback) {
          callback(null);
        },
      },
    }),
  });
  try {
    return await work({
      connection,
      db,
      async lock(scope, busyMessage = 'Identity operation busy') {
        const name = createHash('sha256').update(scope).digest('hex');
        const [rows] = await connection.execute<RowDataPacket[]>(
          'SELECT GET_LOCK(?, 5) AS acquired',
          [name],
        );
        if (Number(rows[0]?.acquired) !== 1) throw new Error(busyMessage);
      },
    });
  } finally {
    // Destroy the connection so a lost result can never return a held lock to the pool.
    raw.destroy();
    await db.destroy();
  }
}
