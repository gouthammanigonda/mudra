import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createIdentityTokenGate } from '../../src/domains/identity/token-gate.js';
import {
  createRecoveryDelivery,
  type RecoveryMail,
} from '../../src/domains/identity/recovery-delivery.js';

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
});
const origin = 'https://mudra.example.invalid';
const gate = createIdentityTokenGate(database, randomBytes(32));
const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
const register = async (email: string) => {
  const response = await auth.handler(
    new Request(origin + '/api/auth/sign-up/email', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email, name: 'Synthetic', password: 'Synthetic-only-passphrase-123' }),
    }),
  );
  assert.equal(response.status, 200);
  return (await response.json()).user.id as string;
};
const token = () => randomBytes(32).toString('hex');

try {
  const user = await register('recovery-delivery@example.invalid');
  const other = await register('recovery-delivery-other@example.invalid');
  const sent: RecoveryMail[] = [];
  const deliver = createRecoveryDelivery({
    origin,
    gate,
    transport: async (mail) => {
      sent.push(mail);
      return 'accepted';
    },
  });
  const first = token();
  const latest = token();
  await gate.issue(user, 'RESET_PASSWORD', first);
  await gate.issue(user, 'RESET_PASSWORD', latest);
  assert.equal(await deliver(user, 'RESET_PASSWORD', first), 'stale');
  assert.equal(await deliver(other, 'RESET_PASSWORD', latest), 'stale');
  assert.equal(await deliver(user, 'VERIFY_EMAIL', latest), 'stale');
  assert.equal(sent.length, 0);
  assert.equal(await deliver(user, 'RESET_PASSWORD', latest), 'accepted');
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.to, 'recovery-delivery@example.invalid');
  const link = new URL(sent[0]!.text.split('\n\n')[1]!);
  assert.equal(link.origin, origin);
  assert.equal(link.pathname, '/reset-password');
  assert.equal(link.search, '');
  const fragment = new URLSearchParams(link.hash.slice(1));
  assert.ok(fragment.get('token') === latest);
  assert.equal(fragment.has('userId'), false);
  assert.deepEqual([...fragment.keys()], ['token']);
  assert.equal(new URL(link.pathname, origin).hash, '');
  assert.equal(await gate.claim(user, 'RESET_PASSWORD', latest), true);
  assert.equal(await deliver(user, 'RESET_PASSWORD', latest), 'stale');

  const verification = token();
  await gate.issue(user, 'VERIFY_EMAIL', verification);
  assert.equal(await deliver(user, 'VERIFY_EMAIL', verification), 'accepted');
  assert.equal(new URL(sent[1]!.text.split('\n\n')[1]!).pathname, '/verify-email');
  await database.execute(
    'UPDATE identity_token_gate SET expires_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND purpose = ?',
    [user, 'VERIFY_EMAIL'],
  );
  assert.equal(await deliver(user, 'VERIFY_EMAIL', verification), 'stale');
  const fresh = token();
  await gate.issue(user, 'RESET_PASSWORD', fresh);
  let attempts = 0;
  const fail = createRecoveryDelivery({
    origin,
    gate,
    transport: async () => {
      attempts++;
      throw new Error('synthetic sensitive provider error');
    },
  });
  assert.equal(await fail(user, 'RESET_PASSWORD', fresh), 'unknown');
  assert.equal(attempts, 1);
  const reject = createRecoveryDelivery({ origin, gate, transport: async () => 'rejected' });
  assert.equal(await reject(user, 'RESET_PASSWORD', fresh), 'rejected');
  let aborted = false;
  const timeout = createRecoveryDelivery({
    origin,
    gate,
    timeoutMs: 20,
    transport: async (_mail, signal) =>
      new Promise<'unknown'>((resolve) => {
        signal.addEventListener(
          'abort',
          () => {
            aborted = true;
            resolve('unknown');
          },
          { once: true },
        );
      }),
  });
  assert.equal(await timeout(user, 'RESET_PASSWORD', fresh), 'unknown');
  assert.equal(aborted, true);
  assert.throws(() =>
    createRecoveryDelivery({
      origin: 'http://mudra.example.invalid',
      gate,
      transport: async () => 'accepted',
    }),
  );
  console.log(
    'Recovery delivery: fixed fragment links, bound recipient, stale/expired/consumed denial, safe failure and abort passed',
  );
} finally {
  await database.end();
}
