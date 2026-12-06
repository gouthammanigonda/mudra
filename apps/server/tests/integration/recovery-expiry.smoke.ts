import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import { createIdentityTokenGate, tokenGateClock } from '../../src/domains/identity/token-gate.js';

const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_NAME, 'mudra_test');
const options = {
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  timezone: 'Z',
};
const database = createPool(options);
const locks = createLockPool({ ...options, connectionLimit: 4 });
const origin = 'https://mudra.example.invalid';
const secret = randomBytes(32).toString('hex');
const key = randomBytes(32);
const auth = createIdentity({ database, origin, secret });
const bridge = createRecoveryBridge({ database, locks, origin, secret, gateKey: key });
const gate = createIdentityTokenGate(database, key);
const email = 'recovery-expiry@example.invalid';
const password = 'Synthetic-only-passphrase-123';
const post = (path: string, body: object) =>
  auth.handler(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

try {
  const signup = await post('sign-up/email', { name: 'Synthetic', email, password });
  assert.equal(signup.status, 200);
  const user = (await signup.json()).user.id as string;
  const cookie = signup.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const reset = await bridge.issue(user, 'RESET_PASSWORD');
  assert.ok(reset);
  const [resetRows] = await database.execute<RowDataPacket[]>(
    "SELECT TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', g.expires_at) DIV 1000 AS gate_ms, TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', v.expiresAt) DIV 1000 AS library_ms, TIMESTAMPDIFF(MICROSECOND, g.issued_at, g.expires_at) DIV 1000 AS lifetime_ms FROM identity_token_gate g JOIN verification v ON BINARY v.value = BINARY g.user_id WHERE g.user_id = ? AND g.purpose = 'RESET_PASSWORD' AND BINARY v.identifier = BINARY ?",
    [user, 'reset-password:' + reset],
  );
  assert.equal(resetRows.length, 1);
  assert.ok(Number(resetRows[0]?.gate_ms) <= Number(resetRows[0]?.library_ms));
  assert.ok(Number(resetRows[0]?.lifetime_ms) <= 1800000);
  const verification = await bridge.issue(user, 'VERIFY_EMAIL', cookie);
  assert.ok(verification);
  const jwt = JSON.parse(Buffer.from(verification.split('.')[1]!, 'base64url').toString('utf8'));
  const [verifyRows] = await database.execute<RowDataPacket[]>(
    "SELECT TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', expires_at) DIV 1000 AS gate_ms, TIMESTAMPDIFF(MICROSECOND, issued_at, expires_at) DIV 1000 AS lifetime_ms FROM identity_token_gate WHERE user_id = ? AND purpose = 'VERIFY_EMAIL'",
    [user],
  );
  assert.ok(Number(verifyRows[0]?.gate_ms) <= jwt.exp * 1000);
  assert.ok(Number(verifyRows[0]?.lifetime_ms) <= 86400000);
  assert.equal(await bridge.verify(user, verification), true);

  // An earlier issuance deadline cannot be renewed by a delayed gate registration.
  const deadline = (await tokenGateClock(database)) + 60000;
  const delayed = randomBytes(32).toString('hex');
  assert.equal(await gate.issue(user, 'RESET_PASSWORD', delayed, undefined, deadline), true);
  const [rows] = await database.execute<RowDataPacket[]>(
    "SELECT TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', expires_at) DIV 1000 AS expiry_ms FROM identity_token_gate WHERE user_id = ? AND purpose = 'RESET_PASSWORD'",
    [user],
  );
  assert.equal(Number(rows[0]?.expiry_ms), deadline);
  assert.equal(
    await gate.issue(user, 'RESET_PASSWORD', delayed, undefined, deadline + 60000),
    false,
  );
  assert.equal(
    await gate.issue(
      user,
      'RESET_PASSWORD',
      randomBytes(32).toString('hex'),
      undefined,
      await tokenGateClock(database),
    ),
    false,
  );
  await database.execute(
    "UPDATE identity_token_gate SET expires_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND purpose = 'RESET_PASSWORD'",
    [user],
  );
  assert.equal(await gate.claim(user, 'RESET_PASSWORD', delayed), false);
  assert.equal(await gate.deliveryTarget(user, 'RESET_PASSWORD', delayed), null);
  console.log(
    'Recovery expiry: actual library deadlines capped, delayed registration, same-token non-renewal and exact boundary denial passed',
  );
} finally {
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
