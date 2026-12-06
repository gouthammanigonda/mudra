import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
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
const auth = createIdentity({ database, origin, secret });
const bridge = createRecoveryBridge({ database, locks, origin, secret, gateKey: randomBytes(32) });
const email = 'recovery-lock-loss@example.invalid';
const password = 'Synthetic-only-passphrase-123';
const replacement = 'Synthetic-only-passphrase-456';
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
  const userId = (await signup.json()).user.id as string;
  const token = await bridge.issue(userId, 'RESET_PASSWORD');
  assert.ok(token);
  const blocker = await database.getConnection();
  let operation: Promise<boolean> | undefined;
  try {
    await blocker.beginTransaction();
    await blocker.execute('SELECT id FROM account WHERE userId = ? FOR UPDATE', [userId]);
    // Prevent the password write, wait for the gate claim, then kill the lock-owning connection.
    operation = bridge.reset(userId, token, replacement).catch(() => false);
    const name = createHash('sha256')
      .update('mudra-identity-recovery:' + userId)
      .digest('hex');
    let killed = false;
    for (let i = 0; i < 100; i++) {
      const [rows] = await database.execute<RowDataPacket[]>(
        'SELECT consumed_at, IS_USED_LOCK(?) AS holder FROM identity_token_gate WHERE user_id = ? AND purpose = ?',
        [name, userId, 'RESET_PASSWORD'],
      );
      const holder = Number(rows[0]?.holder);
      if (rows[0]?.consumed_at && Number.isSafeInteger(holder) && holder > 0) {
        await database.query('KILL CONNECTION ' + holder);
        killed = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(killed, true, 'Must interrupt a claimed in-flight operation');
  } finally {
    await blocker.rollback();
    blocker.release();
    if (operation) assert.equal(await operation, false);
  }
  assert.equal(await bridge.reset(userId, token, replacement), false);
  assert.equal((await post('sign-in/email', { email, password })).status, 200);
  assert.ok((await post('sign-in/email', { email, password: replacement })).status >= 400);
  const fresh = await bridge.issue(userId, 'RESET_PASSWORD');
  assert.ok(fresh);
  assert.equal(await bridge.reset(userId, fresh, replacement), true);
  console.log(
    'Recovery lock loss: killed physical connection, no stale password write, consumed claim retained and fresh reset passed',
  );
} finally {
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
