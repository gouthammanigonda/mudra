import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import { createIdentityTokenGate } from '../../src/domains/identity/token-gate.js';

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
const gateKey = randomBytes(32);
const bridge = createRecoveryBridge({ database, locks, origin, secret, gateKey });
const gate = createIdentityTokenGate(database, gateKey);
const original = 'Synthetic-only-password-123';
const replacement = 'Synthetic-only-password-456';
const resetPassword = 'Synthetic-only-password-789';
const post = (path: string, body: object) =>
  auth.handler(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
const session = async (cookie: string) =>
  (
    await auth.handler(new Request(origin + '/api/auth/get-session', { headers: { cookie } }))
  ).json();
async function fixture(name: string, verified = true) {
  const email = name + '@example.invalid';
  const sign = await post('sign-up/email', { email, name: 'Synthetic', password: original });
  assert.equal(sign.status, 200);
  const first = cookieFrom(sign);
  const current = await session(first);
  const userId = current.user.id as string;
  if (verified) {
    await database.execute('UPDATE `user` SET emailVerified=1 WHERE id=?', [userId]);
  }
  const login = await post('sign-in/email', { email, password: original });
  assert.equal(login.status, 200);
  return {
    email,
    userId,
    sessionId: current.session.id as string,
    first,
    second: cookieFrom(login),
  };
}
const change = (f: Awaited<ReturnType<typeof fixture>>, password = original) =>
  bridge.changePassword(f, f.first, password, replacement);
async function clock(id: string) {
  const [rows] = await database.execute<RowDataPacket[]>(
    'SELECT createdAt,updatedAt,expiresAt FROM session WHERE id=?',
    [id],
  );
  assert.equal(rows.length, 1);
  return rows[0]!;
}
async function lockHolder(userId: string) {
  const name = createHash('sha256')
    .update('mudra-identity-recovery:' + userId)
    .digest('hex');
  for (let i = 0; i < 100; i++) {
    const [rows] = await database.execute<RowDataPacket[]>('SELECT IS_USED_LOCK(?) AS holder', [
      name,
    ]);
    const holder = Number(rows[0]?.holder);
    if (Number.isSafeInteger(holder) && holder > 0) return holder;
    await delay(25);
  }
  throw new Error('Credential guard was not acquired');
}
try {
  const unverified = await fixture('change-unverified', false);
  assert.deepEqual(await change(unverified), { kind: 'ineligible' });
  const fresh = await fixture('change-guard-fresh');
  const other = await fixture('change-guard-other');
  assert.deepEqual(await bridge.changePassword(fresh, other.first, original, replacement), {
    kind: 'unauthenticated',
  });
  const freshReset = await bridge.issue(fresh.userId, 'RESET_PASSWORD');
  const otherReset = await bridge.issue(other.userId, 'RESET_PASSWORD');
  assert.ok(freshReset && otherReset);
  // A synthetic independent verification gate must survive a password change.
  const verification = randomBytes(32).toString('hex');
  assert.equal(await gate.issue(fresh.userId, 'VERIFY_EMAIL', verification), true);
  const before = await clock(fresh.sessionId);
  assert.deepEqual(await change(fresh, 'incorrect-password'), { kind: 'invalid-credentials' });
  assert.deepEqual(await clock(fresh.sessionId), before);
  assert.equal(await gate.resolveCurrentUser('RESET_PASSWORD', freshReset), fresh.userId);
  assert.ok(await session(fresh.second));
  await database.execute(
    'UPDATE session SET createdAt=CURRENT_TIMESTAMP(3)-INTERVAL 11 MINUTE,updatedAt=CURRENT_TIMESTAMP(3)-INTERVAL 1 MINUTE WHERE id=?',
    [fresh.sessionId],
  );
  const result = await change(fresh);
  assert.equal(result.kind, 'changed');
  if (result.kind !== 'changed') throw new Error('Expected replacement');
  assert.equal(await session(fresh.first), null);
  assert.equal(await session(fresh.second), null);
  const next = await session(result.cookie.split(';')[0]!);
  assert.equal(next.user.id, fresh.userId);
  assert.notEqual(next.session.id, fresh.sessionId);
  assert.ok(await session(other.first));
  assert.equal(await gate.resolveCurrentUser('RESET_PASSWORD', freshReset), null);
  assert.equal(await gate.deliveryTarget(fresh.userId, 'RESET_PASSWORD', freshReset), null);
  assert.equal(await bridge.reset(fresh.userId, freshReset, resetPassword), false);
  assert.equal(await gate.resolveCurrentUser('RESET_PASSWORD', otherReset), other.userId);
  assert.equal(await gate.resolveCurrentUser('VERIFY_EMAIL', verification), fresh.userId);
  const newReset = await bridge.issue(fresh.userId, 'RESET_PASSWORD');
  assert.ok(newReset && newReset !== freshReset);
  assert.equal(await gate.resolveCurrentUser('RESET_PASSWORD', newReset), fresh.userId);
  assert.equal(await gate.resolveCurrentUser('RESET_PASSWORD', freshReset), null);
  assert.ok(
    (await post('sign-in/email', { email: fresh.email, password: original })).status >= 400,
  );
  assert.equal(
    (await post('sign-in/email', { email: fresh.email, password: replacement })).status,
    200,
  );

  const expired = await fixture('change-guard-expired');
  await database.execute(
    'UPDATE session SET createdAt=CURRENT_TIMESTAMP(3)-INTERVAL 2 DAY,updatedAt=CURRENT_TIMESTAMP(3)-INTERVAL 24 HOUR WHERE id=?',
    [expired.sessionId],
  );
  const expiredClock = await clock(expired.sessionId);
  assert.deepEqual(await change(expired), { kind: 'unauthenticated' });
  assert.deepEqual(await clock(expired.sessionId), expiredClock);

  // Force the reset to own the same per-user guard first. A queued change
  // must revalidate its old session after reset, rather than trust admission.
  const race = await fixture('change-guard-race');
  const token = await bridge.issue(race.userId, 'RESET_PASSWORD');
  assert.ok(token);
  const blocker = await database.getConnection();
  let reset: Promise<boolean> | undefined;
  let pending: ReturnType<typeof change> | undefined;
  try {
    await blocker.beginTransaction();
    await blocker.execute('SELECT id FROM account WHERE userId=? FOR UPDATE', [race.userId]);
    reset = bridge.reset(race.userId, token, resetPassword);
    void reset.catch(() => {});
    await lockHolder(race.userId);
    pending = change(race);
    void pending.catch(() => {});
    await blocker.commit();
    assert.equal(await reset, true);
    assert.deepEqual(await pending, { kind: 'unauthenticated' });
  } finally {
    await blocker.rollback();
    blocker.release();
    await reset?.catch(() => {});
    await pending?.catch(() => {});
  }
  assert.equal(
    (await post('sign-in/email', { email: race.email, password: resetPassword })).status,
    200,
  );
  assert.ok(
    (await post('sign-in/email', { email: race.email, password: replacement })).status >= 400,
  );

  // Two valid sessions submit the same old password. The shared guard must
  // let only one change commit; the other must see its revoked session.
  const competing = await fixture('change-guard-competing');
  const alternate = 'Synthetic-only-password-alternate';
  const secondSession = await session(competing.second);
  const outcomes = await Promise.all([
    change(competing),
    bridge.changePassword(
      { userId: competing.userId, sessionId: secondSession.session.id as string },
      competing.second,
      original,
      alternate,
    ),
  ]);
  assert.equal(outcomes.filter((value) => value.kind === 'changed').length, 1);
  assert.equal(outcomes.filter((value) => value.kind === 'unauthenticated').length, 1);
  const winner = outcomes.find((value) => value.kind === 'changed');
  assert.ok(winner);
  assert.equal(await session(competing.first), null);
  assert.equal(await session(competing.second), null);
  assert.equal((await session(winner.cookie.split(';')[0]!)).user.id, competing.userId);

  // Reverse the earlier reset race: change owns the guard, then reset queues.
  // RT-01: a successful change consumes the old reset token before reset obtains the guard.
  const reverse = await fixture('change-guard-reverse');
  const reverseToken = await bridge.issue(reverse.userId, 'RESET_PASSWORD');
  assert.ok(reverseToken);
  const reverseBlocker = await database.getConnection();
  let changing: ReturnType<typeof change> | undefined;
  let resetting: Promise<boolean> | undefined;
  try {
    await reverseBlocker.beginTransaction();
    await reverseBlocker.execute('SELECT id FROM account WHERE userId=? FOR UPDATE', [
      reverse.userId,
    ]);
    changing = change(reverse);
    void changing.catch(() => {});
    await lockHolder(reverse.userId);
    resetting = bridge.reset(reverse.userId, reverseToken, resetPassword);
    void resetting.catch(() => {});
    await reverseBlocker.commit();
    const changed = await changing;
    assert.equal(changed.kind, 'changed');
    assert.equal(await resetting, false);
    if (changed.kind !== 'changed') throw new Error('Expected serialized change');
    assert.equal((await session(changed.cookie.split(';')[0]!)).user.id, reverse.userId);
  } finally {
    await reverseBlocker.rollback();
    reverseBlocker.release();
    await changing?.catch(() => {});
    await resetting?.catch(() => {});
  }
  assert.equal(
    (await post('sign-in/email', { email: reverse.email, password: replacement })).status,
    200,
  );
  assert.ok(
    (await post('sign-in/email', { email: reverse.email, password: resetPassword })).status >= 400,
  );
  console.log('Password change guard: concurrent changes and reverse reset ordering passed');

  // Kill the physical connection owning both the shared named lock and
  // the transaction while it is blocked on the credential row.
  const killed = await fixture('change-guard-lock-loss');
  const killedReset = await bridge.issue(killed.userId, 'RESET_PASSWORD');
  assert.ok(killedReset);
  const held = await database.getConnection();
  let operation: ReturnType<typeof change> | undefined;
  try {
    await held.beginTransaction();
    await held.execute('SELECT id FROM account WHERE userId=? FOR UPDATE', [killed.userId]);
    operation = change(killed);
    void operation.catch(() => {});
    const holder = await lockHolder(killed.userId);
    await database.query('KILL CONNECTION ' + holder);
    await assert.rejects(operation);
  } finally {
    await held.rollback();
    held.release();
    await operation?.catch(() => {});
  }
  assert.equal(await gate.resolveCurrentUser('RESET_PASSWORD', killedReset), killed.userId);
  assert.ok(await session(killed.first));
  assert.ok(await session(killed.second));
  assert.equal(
    (await post('sign-in/email', { email: killed.email, password: original })).status,
    200,
  );
  assert.ok(
    (await post('sign-in/email', { email: killed.email, password: replacement })).status >= 400,
  );
  console.log(
    'Password change guard: eligibility, session binding, aged proof, rotation, reset serialization and lock-loss rollback passed',
  );
} finally {
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
