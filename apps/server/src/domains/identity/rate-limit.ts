import { createHmac } from 'node:crypto';
import type { Pool, RowDataPacket } from 'mysql2/promise';

interface RatePolicy {
  name: string;
  limit: number;
  windowSeconds: number;
}

export interface RateDecision {
  allowed: boolean;
  retryAfterSeconds: number;
  releaseOnSuccess?: () => Promise<void>;
}

// The caller supplies a canonical, trusted scope. Never trust forwarded IP headers directly.
export function createRateLimiter(pool: Pool, key: Buffer) {
  if (key.length < 32) throw new Error('Invalid rate-limit key');
  const secret = Buffer.from(key);

  async function take(policy: RatePolicy, scope: readonly string[], refundable: boolean): Promise<RateDecision> {
      const { name, limit, windowSeconds } = policy;
      if (
        !/^[a-z0-9_-]{1,48}$/.test(name) ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 1000000 ||
        !Number.isSafeInteger(windowSeconds) ||
        windowSeconds < 1 ||
        windowSeconds > 86400 ||
        scope.length === 0 ||
        scope.length > 4 ||
        scope.some((part) => !part || Buffer.byteLength(part) > 1024)
      ) {
        throw new Error('Invalid rate-limit policy or scope');
      }

      const digest = createHmac('sha256', secret)
        .update(JSON.stringify([name, ...scope]))
        .digest();
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [clock] = await connection.query<RowDataPacket[]>(
          'SELECT FLOOR(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))) AS nowSeconds',
        );
        const now = Number(clock[0]?.nowSeconds);
        if (!Number.isSafeInteger(now) || now <= 0) throw new Error('Invalid database clock');
        const start = now - (now % windowSeconds);
        const end = start + windowSeconds;
        const utc = (seconds: number) =>
          new Date(seconds * 1000).toISOString().slice(0, 23).replace('T', ' ');
        const windowStart = utc(start);
        const expiresAt = utc(end);
        await connection.execute(
          `INSERT INTO rate_limit_counter (policy, scope_digest, window_start, count, expires_at)
           VALUES (?, ?, ?, 0, ?)
           ON DUPLICATE KEY UPDATE count = count`,
          [name, digest, windowStart, expiresAt],
        );
        const [rows] = await connection.execute<RowDataPacket[]>(
          `SELECT count FROM rate_limit_counter
           WHERE policy = ? AND scope_digest = ? AND window_start = ? FOR UPDATE`,
          [name, digest, windowStart],
        );
        const count = Number(rows[0]?.count);
        if (rows.length !== 1 || !Number.isSafeInteger(count) || count < 0) {
          throw new Error('Invalid rate-limit counter');
        }
        const allowed = count < limit;
        // Denied reservations must not consume capacity or distort a later success refund.
        const next = refundable ? count + Number(allowed) : Math.min(count + 1, limit + 1);
        await connection.execute(
          'UPDATE rate_limit_counter SET count = ? WHERE policy = ? AND scope_digest = ? AND window_start = ?',
          [next, name, digest, windowStart],
        );
        await connection.commit();
        if (!allowed) return { allowed: false, retryAfterSeconds: Math.max(1, end - now) };
        if (!refundable) return { allowed: true, retryAfterSeconds: 0 };

        // This closure is server-only, scoped to the original window and usable once.
        // A crash or ambiguous refund retains the reservation rather than admitting extra guesses.
        let released = false;
        return {
          allowed: true,
          retryAfterSeconds: 0,
          async releaseOnSuccess() {
            if (released) return;
            released = true;
            await pool.execute(
              `UPDATE rate_limit_counter SET count = count - 1
               WHERE policy = ? AND scope_digest = ? AND window_start = ?
                 AND count > 0 AND expires_at > UTC_TIMESTAMP(3)`,
              [name, digest, windowStart],
            );
          },
        };
      } catch {
        await connection.rollback();
        throw new Error('Rate limiter unavailable');
      } finally {
        connection.release();
      }
  }

  return {
    consume: (policy: RatePolicy, scope: readonly string[]) => take(policy, scope, false),
    reserveFailure: (policy: RatePolicy, scope: readonly string[]) => take(policy, scope, true),
    async purgeExpired(): Promise<void> {
      await pool.execute(
        'DELETE FROM rate_limit_counter WHERE expires_at <= UTC_TIMESTAMP(3) LIMIT 1000',
      );
    },
  };
}
