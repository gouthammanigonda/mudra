import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';

const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_NAME, 'mudra_test');
const pool = createPool({
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  timezone: 'Z',
  connectionLimit: 8,
});
const key = randomBytes(32);
const policy = { name: 'identity-smoke', limit: 5, windowSeconds: 86400 };
const scope = ['synthetic@example.invalid', '192.0.2.10'];

try {
  assert.throws(() => createRateLimiter(pool, Buffer.alloc(8)));
  const limiter = createRateLimiter(pool, key);
  await assert.rejects(limiter.consume({ ...policy, limit: 0 }, scope));
  const requests = Array.from({ length: 20 }, () => limiter.consume(policy, scope));
  const results = await Promise.all(requests);
  assert.equal(results.filter((result) => result.allowed).length, 5);
  assert.ok(results.filter((result) => !result.allowed).every((r) => r.retryAfterSeconds > 0));
  const restarted = createRateLimiter(pool, key);
  assert.equal((await restarted.consume(policy, scope)).allowed, false);
  assert.equal((await restarted.consume(policy, ['another@example.invalid'])).allowed, true);
  assert.equal((await restarted.consume({ ...policy, name: 'other-policy' }, scope)).allowed, true);
  const [rows] = await pool.query<RowDataPacket[]>(
    'SELECT count, OCTET_LENGTH(scope_digest) AS digestBytes FROM rate_limit_counter WHERE policy = ?',
    [policy.name],
  );
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => Number(row.digestBytes) === 32));
  const counts = rows.map((row) => Number(row.count)).sort((a, b) => a - b);
  assert.deepEqual(counts, [1, 6]);
  await pool.execute(
    'UPDATE rate_limit_counter SET expires_at = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE policy = ?',
    [policy.name],
  );
  await limiter.purgeExpired();
  const [remaining] = await pool.query<RowDataPacket[]>(
    'SELECT policy FROM rate_limit_counter WHERE policy IN (?, ?)',
    [policy.name, 'other-policy'],
  );
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0]?.policy, 'other-policy');
  console.log('Durable limiter: concurrency, saturation, isolation, restart and cleanup passed');
} finally {
  await pool.end();
}
