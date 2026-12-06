import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool } from 'mysql2/promise';
import { createPool as createLockPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';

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
const post = (path: string, body: object) =>
  auth.handler(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
const session = async (cookie: string) =>
  (
    await auth.handler(new Request(origin + '/api/auth/get-session', { headers: { cookie } }))
  ).json();
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');

try {
  const email = 'recovery-bridge@example.invalid';
  const password = 'Synthetic-only-passphrase-123';
  const replacement = 'Synthetic-only-passphrase-456';
  const signup = await post('sign-up/email', { email, password, name: 'Synthetic' });
  assert.equal(signup.status, 200);
  const userId = (await signup.json()).user.id as string;
  const cookie = cookieFrom(signup);
  assert.equal((await session(cookie)).user.emailVerified, false);

  const old = await bridge.issue(userId, 'VERIFY_EMAIL', cookie);
  assert.ok(old);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  const latest = await bridge.issue(userId, 'VERIFY_EMAIL', cookie);
  assert.ok(latest && latest !== old);
  assert.equal(await bridge.verify(userId, old), false);
  assert.equal((await session(cookie)).user.emailVerified, false);
  const verifies = await Promise.all([
    bridge.verify(userId, latest),
    bridge.verify(userId, latest),
  ]);
  assert.equal(verifies.filter(Boolean).length, 1);
  assert.equal((await session(cookie)).user.emailVerified, true);

  const first = await bridge.issue(userId, 'RESET_PASSWORD');
  const second = await bridge.issue(userId, 'RESET_PASSWORD');
  assert.ok(first && second && first !== second);
  assert.equal(await bridge.reset(userId, first, replacement), false);
  const resets = await Promise.all([
    bridge.reset(userId, second, replacement),
    bridge.reset(userId, second, password),
  ]);
  assert.equal(resets.filter(Boolean).length, 1);
  assert.equal(await session(cookie), null);
  assert.equal(await bridge.reset(userId, second, password), false);
  const expectedPassword = resets[0] ? replacement : password;
  const rejectedPassword = resets[0] ? password : replacement;
  assert.equal((await post('sign-in/email', { email, password: expectedPassword })).status, 200);
  assert.ok((await post('sign-in/email', { email, password: rejectedPassword })).status >= 400);
  const third = await bridge.issue(userId, 'RESET_PASSWORD');
  assert.ok(third);
  assert.equal(await bridge.reset(userId, third, 'Synthetic-only-passphrase-789'), true);
  console.log(
    'Recovery bridge: actual library reissue, one-time claim, reset revocation and new issue passed',
  );
} finally {
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
