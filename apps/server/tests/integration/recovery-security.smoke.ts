import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { createPool as createLockPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { createCoreAdmission } from '../../src/domains/identity/core-admission.js';
import { createCoreHttpBoundary } from '../../src/domains/identity/core-http-boundary.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { createRecoveryAdmission } from '../../src/domains/identity/recovery-admission.js';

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
  connectionLimit: 8,
};
const database = createPool(options);
const locks = createLockPool({ ...options, connectionLimit: 4 });
const origin = 'https://mudra.example.invalid';
const secret = randomBytes(32).toString('hex');
const gateKey = randomBytes(32);
const auth = createIdentity({ database, origin, secret });
const bridge = createRecoveryBridge({ database, locks, origin, secret, gateKey });
const limiter = createRateLimiter(database, randomBytes(32));
const admission = createRecoveryAdmission(limiter);
const csrf = createAccountCsrf({ database, origin, auth, key: randomBytes(32) });
const boundary = createCoreHttpBoundary({
  auth,
  origin,
  csrf,
  signupVerification: async () => {},
  admit: createCoreAdmission(limiter),
});
const password = 'Synthetic-only-passphrase-123';
const replacement = 'Synthetic-only-passphrase-456';
const email = 'recovery-security@example.invalid';
const ip = '192.0.2.80';
const post = (path: string, body: object) =>
  auth.handler(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
const register = async (address: string) => {
  const response = await post('sign-up/email', { email: address, name: 'Synthetic', password });
  assert.equal(response.status, 200);
  const { user } = await response.json();
  return user.id as string;
};

try {
  const requests = await Promise.all(
    Array.from({ length: 8 }, () => admission('recovery', ip, email)),
  );
  assert.equal(requests.filter((result) => result.allowed).length, 3);
  const denied = await admission('recovery', '192.0.2.81', email.toUpperCase());
  assert.equal(denied.allowed, false);
  assert.ok(denied.retryAfterSeconds > 0);
  assert.equal((await admission('verification', ip, email)).allowed, true);
  for (let i = 0; i < 20; i++) {
    assert.equal(
      (await admission('verification', '192.0.2.82', 'test' + i + '@example.invalid')).allowed,
      true,
    );
  }
  assert.equal(
    (await admission('verification', '192.0.2.82', 'other@example.invalid')).allowed,
    false,
  );
  console.log('Recovery security: durable delivery admission passed');

  const user = await register(email);
  const other = await register('recovery-security-other@example.invalid');
  const token = await bridge.issue(user, 'RESET_PASSWORD');
  assert.ok(token);
  assert.equal(await bridge.reset(other, token, replacement), false);

  // The ordinary browser boundary must never forward raw library recovery endpoints.
  for (const path of [
    'request-password-reset',
    'reset-password',
    'send-verification-email',
    'verify-email',
  ]) {
    const result = await boundary(
      new Request(origin + '/api/auth/' + path, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: '{}',
      }),
      ip,
    );
    assert.equal(result.status, 404);
  }
  assert.equal(
    (await boundary(new Request(origin + '/api/auth/verify-email?token=synthetic'), ip)).status,
    400,
  );

  // Force exact expiry in the gate rather than waiting thirty minutes.
  await database.execute(
    'UPDATE identity_token_gate SET expires_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND purpose = ?',
    [user, 'RESET_PASSWORD'],
  );
  assert.equal(await bridge.reset(user, token, replacement), false);
  assert.equal((await post('sign-in/email', { email, password })).status, 200);

  // Exercise real MySQL lock contention and release. This is NOT a mid-operation lock-loss proof.
  const lock = await locks.promise().getConnection();
  const name = createHash('sha256')
    .update('mudra-identity-recovery:' + user)
    .digest('hex');
  try {
    const [rows] = await lock.execute<RowDataPacket[]>('SELECT GET_LOCK(?, 0) AS acquired', [name]);
    assert.equal(Number(rows[0]?.acquired), 1);
    await assert.rejects(bridge.issue(user, 'RESET_PASSWORD'), /Recovery operation busy/);
  } finally {
    await lock.execute('SELECT RELEASE_LOCK(?)', [name]);
    lock.release();
  }
  const fresh = await bridge.issue(user, 'RESET_PASSWORD');
  assert.ok(fresh);
  assert.equal(await bridge.reset(user, fresh, replacement), true);
  console.log(
    'Recovery security: cross-account, raw-route denial, gate expiry and lock contention passed',
  );
} finally {
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
