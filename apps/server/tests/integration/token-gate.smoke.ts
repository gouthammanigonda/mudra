import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createIdentityTokenGate } from '../../src/domains/identity/token-gate.js';

const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_NAME, 'mudra_test');
const database = createPool({
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  timezone: 'Z',
  connectionLimit: 8,
});
const key = randomBytes(32);
const gate = createIdentityTokenGate(database, key);
const origin = 'https://mudra.example.invalid';
const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
const token = () => randomBytes(32).toString('hex');

try {
  const register = async (email: string) => {
    const response = await auth.handler(
      new Request(origin + '/api/auth/sign-up/email', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({
          email,
          name: 'Synthetic',
          password: 'Synthetic-only-passphrase-123',
        }),
      }),
    );
    assert.equal(response.status, 200);
    return (await response.json()).user.id as string;
  };
  const user = await register('token-gate@example.invalid');
  const other = await register('token-gate-other@example.invalid');
  const first = token();
  const latest = token();
  const verification = token();
  assert.equal(await gate.issue(user, 'RESET_PASSWORD', first), true);
  assert.equal(await gate.issue(user, 'RESET_PASSWORD', latest), true);
  assert.equal(await gate.issue(user, 'VERIFY_EMAIL', verification), true);
  assert.equal(await gate.claim(user, 'RESET_PASSWORD', first), false);
  assert.equal(await gate.claim(other, 'RESET_PASSWORD', latest), false);
  await assert.rejects(gate.issue(other, 'RESET_PASSWORD', latest));
  assert.equal(await gate.claim(other, 'RESET_PASSWORD', latest), false);
  assert.equal(await gate.claim(user, 'VERIFY_EMAIL', latest), false);
  const claims = await Promise.all(
    Array.from({ length: 12 }, () => gate.claim(user, 'RESET_PASSWORD', latest)),
  );
  assert.equal(claims.filter(Boolean).length, 1);
  assert.equal(await gate.issue(user, 'RESET_PASSWORD', latest), false);
  const restarted = createIdentityTokenGate(database, key);
  assert.equal(await restarted.claim(user, 'RESET_PASSWORD', latest), false);
  assert.equal(await restarted.claim(user, 'VERIFY_EMAIL', verification), true);
  const next = token();
  assert.equal(await restarted.issue(user, 'RESET_PASSWORD', next), true);
  const [rows] = await database.execute<RowDataPacket[]>(
    `SELECT token_digest, consumed_at,
      TIMESTAMPDIFF(SECOND, issued_at, expires_at) AS lifetime
     FROM identity_token_gate WHERE user_id = ? AND purpose = 'RESET_PASSWORD'`,
    [user],
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.token_digest.length, 32);
  assert.equal(rows[0]?.consumed_at, null);
  assert.equal(Number(rows[0]?.lifetime), 1800);
  await database.execute(
    `UPDATE identity_token_gate SET expires_at = UTC_TIMESTAMP(3)
     WHERE user_id = ? AND purpose = 'RESET_PASSWORD'`,
    [user],
  );
  assert.equal(await gate.claim(user, 'RESET_PASSWORD', next), false);
  assert.equal(await gate.issue(user, 'RESET_PASSWORD', next), false);
  console.log(
    'Identity token gate: reissue, concurrent claim, replay, isolation, expiry and restart passed',
  );
} finally {
  await database.end();
}
