import type { Pool, RowDataPacket } from 'mysql2/promise';

interface SessionIdentity {
  sessionId: string;
  userId: string;
}

// Only call after library-owned cookie/session authentication. A locking SELECT
// evaluates CURRENT_TIMESTAMP at statement start, which may precede a lock wait.
// Acquire the exact row first, then sample the database clock in a new statement.
// This is an internal admission/clock check, not a transaction around domain writes.
export async function checkSessionActivity(
  pool: Pool,
  identity: SessionIdentity,
  qualifyingActivity: boolean,
): Promise<boolean> {
  const connection = await pool.getConnection();
  const scope = [identity.sessionId, identity.sessionId, identity.userId, identity.userId];
  const exact = 'id = ? AND BINARY id = BINARY ? AND userId = ? AND BINARY userId = BINARY ?';
  try {
    await connection.beginTransaction();
    const [locked] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM session WHERE ${exact} FOR UPDATE`,
      scope,
    );
    if (locked.length !== 1) {
      await connection.commit();
      return false;
    }
    // A second locking read is a current read even under REPEATABLE READ.
    // Use the same database timestamp for the decision and optional touch.
    const [valid] = await connection.execute<RowDataPacket[]>(
      `SELECT DATE_FORMAT(CURRENT_TIMESTAMP(3), '%Y-%m-%d %H:%i:%s.%f') AS checkedAt
       FROM session WHERE ${exact}
         AND expiresAt > CURRENT_TIMESTAMP(3)
         AND createdAt > CURRENT_TIMESTAMP(3) - INTERVAL 7 DAY
         AND updatedAt > CURRENT_TIMESTAMP(3) - INTERVAL 24 HOUR
         AND updatedAt BETWEEN createdAt AND CURRENT_TIMESTAMP(3)
       FOR UPDATE`,
      scope,
    );
    const allowed = valid.length === 1;
    if (allowed && qualifyingActivity) {
      const checkedAt: unknown = valid[0]?.checkedAt;
      if (
        typeof checkedAt !== 'string' ||
        !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}$/.test(checkedAt)
      )
        throw new Error('Invalid database session clock');
      // Never extend expiresAt or change createdAt; monotonic within the valid
      // clock range. No touch on passive, expired or revoked sessions.
      await connection.execute(`UPDATE session SET updatedAt = ? WHERE ${exact}`, [
        checkedAt,
        ...scope,
      ]);
    }
    await connection.commit();
    return allowed;
  } catch {
    await connection.rollback();
    throw new Error('Session activity check unavailable');
  } finally {
    connection.release();
  }
}
