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
  const dialect = new MysqlDialect({
    pool: {
      getConnection(callback) {
        callback(null, pinned);
      },
      end(callback) {
        callback(null);
      },
    },
  });
  let outerTransaction = false;
  let savepointDepth = 0;
  const begin = connection.beginTransaction.bind(connection);
  const commit = connection.commit.bind(connection);
  const rollback = connection.rollback.bind(connection);
  connection.beginTransaction = async () => {
    if (outerTransaction) throw new Error('Identity transaction is already open');
    await begin();
    outerTransaction = true;
  };
  connection.commit = async () => {
    if (savepointDepth !== 0) throw new Error('Identity savepoint is still open');
    await commit();
    outerTransaction = false;
  };
  connection.rollback = async () => {
    await rollback();
    outerTransaction = false;
    savepointDepth = 0;
  };

  const createDriver = dialect.createDriver.bind(dialect);
  dialect.createDriver = () => {
    const driver = createDriver();
    const driverBegin = driver.beginTransaction.bind(driver);
    const driverCommit = driver.commitTransaction.bind(driver);
    const driverRollback = driver.rollbackTransaction.bind(driver);

    // Better Auth uses a Kysely transaction for MySQL insert-and-read. MySQL BEGIN
    // would commit our outer transaction, so make the nested work use a savepoint.
    driver.beginTransaction = async (dbConnection, settings) => {
      if (!outerTransaction) return driverBegin(dbConnection, settings);
      if (settings.isolationLevel || settings.accessMode)
        throw new Error('Cannot change isolation inside an identity transaction');
      await connection.query('SAVEPOINT mudra_identity_' + (savepointDepth + 1));
      savepointDepth++;
    };
    driver.commitTransaction = async (dbConnection) => {
      if (!outerTransaction) return driverCommit(dbConnection);
      if (savepointDepth < 1) throw new Error('Missing identity savepoint');
      await connection.query('RELEASE SAVEPOINT mudra_identity_' + savepointDepth);
      savepointDepth--;
    };
    driver.rollbackTransaction = async (dbConnection) => {
      if (!outerTransaction) return driverRollback(dbConnection);
      if (savepointDepth < 1) throw new Error('Missing identity savepoint');
      const name = 'mudra_identity_' + savepointDepth;
      await connection.query('ROLLBACK TO SAVEPOINT ' + name);
      await connection.query('RELEASE SAVEPOINT ' + name);
      savepointDepth--;
    };
    return driver;
  };
  const db = new Kysely<Record<string, never>>({ dialect });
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
