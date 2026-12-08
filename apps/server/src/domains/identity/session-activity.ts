import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';

export interface SessionIdentity {
  sessionId: string;
  userId: string;
}

const exact = 'id = ? AND BINARY id = BINARY ? AND userId = ? AND BINARY userId = BINARY ?';

function sessionScope({ sessionId, userId }: SessionIdentity): string[] {
  return [sessionId, sessionId, userId, userId];
}

// The caller has authenticated the cookie and holds a transaction on this connection.
export async function lockSession(
  connection: Pick<PoolConnection, 'execute'>,
  identity: SessionIdentity,
): Promise<boolean> {
  const [locked] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM session WHERE ${exact} FOR UPDATE`,
    sessionScope(identity),
  );
  return locked.length === 1;
}

// Sample the database clock after obtaining locks. A locking read can wait past expiry.
export async function readLockedSessionClock(
  connection: Pick<PoolConnection, 'execute'>,
  identity: SessionIdentity,
): Promise<string | null> {
  const [valid] = await connection.execute<RowDataPacket[]>(
    `SELECT DATE_FORMAT(CURRENT_TIMESTAMP(3), '%Y-%m-%d %H:%i:%s.%f') AS checkedAt
     FROM session WHERE ${exact}
       AND expiresAt > CURRENT_TIMESTAMP(3)
       AND createdAt > CURRENT_TIMESTAMP(3) - INTERVAL 7 DAY
       AND updatedAt > CURRENT_TIMESTAMP(3) - INTERVAL 24 HOUR
       AND updatedAt BETWEEN createdAt AND CURRENT_TIMESTAMP(3)
     FOR UPDATE`,
    sessionScope(identity),
  );
  if (valid.length !== 1) return null;
  const checkedAt: unknown = valid[0]?.checkedAt;
  if (
    typeof checkedAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}$/.test(checkedAt)
  )
    throw new Error('Invalid database session clock');
  return checkedAt;
}

// This check owns its transaction. Domain writes must lock and recheck within their own.
export async function checkSessionActivity(
  pool: Pool,
  identity: SessionIdentity,
  qualifyingActivity: boolean,
): Promise<boolean> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const checkedAt = (await lockSession(connection, identity))
      ? await readLockedSessionClock(connection, identity)
      : null;
    if (checkedAt !== null && qualifyingActivity) {
      // A qualifying touch changes only the inactivity timestamp.
      await connection.execute(`UPDATE session SET updatedAt = ? WHERE ${exact}`, [
        checkedAt,
        ...sessionScope(identity),
      ]);
    }
    await connection.commit();
    return checkedAt !== null;
  } catch {
    await connection.rollback();
    throw new Error('Session activity check unavailable');
  } finally {
    connection.release();
  }
}
