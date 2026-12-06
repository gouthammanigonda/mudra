import type { Pool, RowDataPacket } from 'mysql2/promise';

interface SessionIdentity {
  sessionId: string;
  userId: string;
}

// Only call after library-owned cookie/session authentication.
// updatedAt is a candidate activity clock with session refresh disabled.
// Passive session inspection must never extend the idle window.
export async function checkSessionActivity(
  pool: Pool,
  identity: SessionIdentity,
  qualifyingActivity: boolean,
): Promise<boolean> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM session
       WHERE id = ? AND BINARY id = BINARY ?
         AND userId = ? AND BINARY userId = BINARY ?
         AND expiresAt > CURRENT_TIMESTAMP(3)
         AND createdAt > CURRENT_TIMESTAMP(3) - INTERVAL 7 DAY
         AND updatedAt > CURRENT_TIMESTAMP(3) - INTERVAL 24 HOUR
         AND updatedAt BETWEEN createdAt AND CURRENT_TIMESTAMP(3)
       FOR UPDATE`,
      [identity.sessionId, identity.sessionId, identity.userId, identity.userId],
    );
    const allowed = rows.length === 1;
    if (allowed && qualifyingActivity) {
      const touchSql = 'UPDATE session SET updatedAt = CURRENT_TIMESTAMP(3) WHERE id = ?';
      await connection.execute(touchSql, [identity.sessionId]);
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
