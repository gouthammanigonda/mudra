import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';

export type TokenGateConnection = Pick<
  PoolConnection,
  'execute' | 'beginTransaction' | 'commit' | 'rollback'
>;

// Database UTC clock, independent of Node and the session time zone.
export async function tokenGateClock(connection: Pick<TokenGateConnection, 'execute'>) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    "SELECT TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', UTC_TIMESTAMP(3)) DIV 1000 AS now_ms",
  );
  const value = Number(rows[0]?.now_ms);
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error('Invalid token clock');
  return value;
}

function utcSqlDate(ms: number) {
  return new Date(ms).toISOString().slice(0, 23).replace('T', ' ');
}

export type IdentityTokenPurpose = 'VERIFY_EMAIL' | 'RESET_PASSWORD';

// Internal gate only. Callers must obtain user ID/token from trusted library callbacks.
export function createIdentityTokenGate(pool: Pool, key: Buffer, deletionFenceEnabled = false) {
  if (key.length < 32) throw new Error('Invalid token gate key');
  const secret = Buffer.from(key);

  function digest(purpose: IdentityTokenPurpose, token: string) {
    if (purpose !== 'VERIFY_EMAIL' && purpose !== 'RESET_PASSWORD') {
      throw new Error('Invalid token purpose');
    }
    if (!token || Buffer.byteLength(token) > 8192) throw new Error('Invalid identity token');
    return createHmac('sha256', secret)
      .update(JSON.stringify([purpose, token]))
      .digest();
  }

  return {
    // Lookup is not authority: the existing locked claim must recheck every condition.
    async resolveCurrentUser(purpose: IdentityTokenPurpose, token: string): Promise<string | null> {
      const fingerprint = digest(purpose, token);
      const [rows] = await pool.execute<RowDataPacket[]>(
        `SELECT user_id FROM identity_token_gate
         WHERE token_digest = ? AND purpose = ?
           AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP(3)`,
        [fingerprint, purpose],
      );
      return rows.length === 1 && typeof rows[0]?.user_id === 'string'
        ? (rows[0].user_id as string)
        : null;
    },
    // Internal delivery lookup: do not accept a caller-supplied destination.
    // Check committed deletion authority before starting provider delivery.
    // An already handed-off email cannot be recalled; token claims recheck authority.
    async deliveryTarget(userId: string, purpose: IdentityTokenPurpose, token: string) {
      const fingerprint = digest(purpose, token);
      const [rows] = await pool.execute<RowDataPacket[]>(
        `SELECT u.email FROM identity_token_gate g
         JOIN \`user\` u ON u.id = g.user_id
         WHERE g.user_id = ? AND BINARY g.user_id = BINARY ?
           AND g.purpose = ? AND g.token_digest = ?
           AND g.consumed_at IS NULL AND g.expires_at > UTC_TIMESTAMP(3)
           AND (g.purpose <> 'VERIFY_EMAIL' OR u.emailVerified = 0)
           ${deletionFenceEnabled ? 'AND NOT EXISTS (SELECT 1 FROM identity_delete_fence f WHERE f.user_id = g.user_id)' : ''}`,
        [userId, userId, purpose, fingerprint],
      );
      return rows.length === 1 && typeof rows[0]?.email === 'string'
        ? (rows[0].email as string)
        : null;
    },
    async issue(
      userId: string,
      purpose: IdentityTokenPurpose,
      token: string,
      pinned?: TokenGateConnection,
      deadlineMs?: number,
    ): Promise<boolean> {
      const fingerprint = digest(purpose, token);
      const seconds = purpose === 'VERIFY_EMAIL' ? 86400 : 1800;
      const owned = pinned ? undefined : await pool.getConnection();
      const connection = pinned ?? owned;
      if (!connection) throw new Error('Identity token connection unavailable');
      try {
        await connection.beginTransaction();
        // Lock a stable parent even for the first issuance. Exact ID comparison is mandatory.
        const [users] = await connection.execute<RowDataPacket[]>(
          'SELECT id FROM `user` WHERE id = ? AND BINARY id = BINARY ? FOR UPDATE',
          [userId, userId],
        );
        if (users.length !== 1) throw new Error('Unknown account');
        const [rows] = await connection.execute<RowDataPacket[]>(
          'SELECT token_digest FROM identity_token_gate WHERE user_id = ? AND purpose = ? FOR UPDATE',
          [userId, purpose],
        );
        const previous = rows[0]?.token_digest;
        // Some library tokens may repeat within a clock tick. Never renew or revive an identical token.
        if (Buffer.isBuffer(previous) && timingSafeEqual(previous, fingerprint)) {
          await connection.commit();
          return false;
        }
        const now = await tokenGateClock(connection);
        if (deadlineMs !== undefined && !Number.isSafeInteger(deadlineMs)) {
          throw new Error('Invalid token deadline');
        }
        const expires = Math.min(now + seconds * 1000, deadlineMs ?? Infinity);
        if (expires <= now) {
          await connection.commit();
          return false;
        }
        const issuedAt = utcSqlDate(now);
        const expiresAt = utcSqlDate(expires);
        // Do not use an upsert: a unique digest collision must never update another user's row.
        if (rows.length === 1) {
          await connection.execute(
            `UPDATE identity_token_gate
             SET token_digest = ?, issued_at = ?, expires_at = ?, consumed_at = NULL
             WHERE user_id = ? AND purpose = ?`,
            [fingerprint, issuedAt, expiresAt, userId, purpose],
          );
        } else {
          await connection.execute(
            `INSERT INTO identity_token_gate
               (user_id, purpose, token_digest, issued_at, expires_at, consumed_at)
             VALUES (?, ?, ?, ?, ?, NULL)`,
            [userId, purpose, fingerprint, issuedAt, expiresAt],
          );
        }
        await connection.commit();
        return true;
      } catch {
        await connection.rollback();
        throw new Error('Identity token issuance unavailable');
      } finally {
        owned?.release();
      }
    },

    async claim(
      userId: string,
      purpose: IdentityTokenPurpose,
      token: string,
      pinned?: TokenGateConnection,
    ): Promise<boolean> {
      const fingerprint = digest(purpose, token);
      const owned = pinned ? undefined : await pool.getConnection();
      const connection = pinned ?? owned;
      if (!connection) throw new Error('Identity token connection unavailable');
      try {
        await connection.beginTransaction();
        const [users] = await connection.execute<RowDataPacket[]>(
          'SELECT id FROM `user` WHERE id = ? AND BINARY id = BINARY ? FOR UPDATE',
          [userId, userId],
        );
        if (users.length !== 1) {
          await connection.commit();
          return false;
        }
        const [result] = await connection.execute<ResultSetHeader>(
          `UPDATE identity_token_gate SET consumed_at = UTC_TIMESTAMP(3)
           WHERE user_id = ? AND purpose = ? AND token_digest = ?
             AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP(3)`,
          [userId, purpose, fingerprint],
        );
        await connection.commit();
        return result.affectedRows === 1;
      } catch {
        await connection.rollback();
        throw new Error('Identity token claim unavailable');
      } finally {
        owned?.release();
      }
    },
  };
}
