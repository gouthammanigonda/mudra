import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';

interface SessionIdentity {
  sessionId: string;
  userId: string;
}

// Caller must already own an active transaction on this exact connection and
// resolve the identity through the library-owned cookie plus the required CSRF proof.
// Acquire the session lock before domain locks; never perform external I/O while held.
// For a qualifying business action, touch only inside the same transaction after
// successful domain checks/writes. Roll back the entire transaction on denial/error.
// A fresh final check can reject a mutation whose session expired during the transaction.
// This primitive does not commit, release, authenticate or authorize a business resource.
export async function checkSessionInTransaction(
  connection: PoolConnection,
  identity: SessionIdentity,
  qualifyingActivity: boolean,
): Promise<boolean> {
  const scope = [identity.sessionId, identity.sessionId, identity.userId, identity.userId];
  const exact = 'id = ? AND BINARY id = BINARY ? AND userId = ? AND BINARY userId = BINARY ?';
  const [locked] = await connection.execute<RowDataPacket[]>(
    `SELECT id FROM session WHERE ${exact} FOR UPDATE`,
    scope,
  );
  if (locked.length !== 1) {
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
  return allowed;
}
 
// Standalone admission: not an atomic authorization guarantee for later domain writes.
export async function checkSessionActivity(
  pool: Pool,
  identity: SessionIdentity,
  qualifyingActivity: boolean,
): Promise<boolean> {
  const connection = await pool.getConnection();
  let reusable = true;
  try {
    await connection.beginTransaction();
    const allowed = await checkSessionInTransaction(connection, identity, qualifyingActivity);
    await connection.commit();
    return allowed;
  } catch {
    try {
      await connection.rollback();
    } catch {
      reusable = false;
      connection.destroy();
    }
    throw new Error('Session activity check unavailable');
  } finally {
    if (reusable) connection.release();
  }
}
