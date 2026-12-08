import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { setTimeout as delay } from 'node:timers/promises';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { checkSessionActivity } from '../../src/domains/identity/session-activity.js';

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
const origin = 'https://mudra.example.invalid';
const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
const csrf = createAccountCsrf({ database, origin, auth, key: randomBytes(32) });
const email = 'session-clock@example.invalid',
  password = 'Synthetic-only-passphrase-123';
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
    .map((v) => v.split(';')[0])
    .join('; ');
const inspect = (cookie: string) =>
  csrf.inspect(
    new Request(origin + '/api/auth/get-session', {
      headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
    }),
  );
const rawSession = async (cookie: string) =>
  (
    await auth.handler(new Request(origin + '/api/auth/get-session', { headers: { cookie } }))
  ).json();
try {
  const signup = await post('sign-up/email', { email, name: 'Synthetic', password });
  assert.equal(signup.status, 200);
  const firstCookie = cookieFrom(signup);
  const login = await post('sign-in/email', { email, password });
  assert.equal(login.status, 200);
  const secondCookie = cookieFrom(login);
  const a = await rawSession(firstCookie),
    b = await rawSession(secondCookie);
  const first = { sessionId: a.session.id as string, userId: a.user.id as string };
  const second = { sessionId: b.session.id as string, userId: b.user.id as string };
  assert.equal(first.userId, second.userId);
  assert.notEqual(first.sessionId, second.sessionId);
  const row = async (id: string) => {
    const [rows] = await database.execute<RowDataPacket[]>(
      'SELECT createdAt,updatedAt,expiresAt FROM session WHERE id=?',
      [id],
    );
    assert.equal(rows.length, 1);
    return rows[0]!;
  };
  const setClock = async (created: string, updated: string, expires: string) => {
    // SQL expressions below are fixed synthetic fixtures, not request input.
    await database.execute(
      `UPDATE session SET createdAt=${created},updatedAt=${updated},expiresAt=${expires} WHERE id=?`,
      [first.sessionId],
    );
  };
  const now = 'CURRENT_TIMESTAMP(3)';
  const future = now + ' + INTERVAL 2 DAY';
  const yesterday = now + ' - INTERVAL 2 DAY';
  const recent = now + ' - INTERVAL 23 HOUR';
  await setClock(yesterday, recent, future);
  const original = await row(first.sessionId),
    other = await row(second.sessionId);
  assert.ok(await inspect(firstCookie));
  assert.deepEqual(await row(first.sessionId), original);
  assert.equal(
    await checkSessionActivity(database, { ...first, userId: 'not-owner' }, true),
    false,
  );
  const parallel = await Promise.all(
    Array.from({ length: 8 }, () => checkSessionActivity(database, first, true)),
  );
  assert.ok(parallel.every(Boolean));
  const touched = await row(first.sessionId);
  assert.ok(touched.updatedAt.getTime() > original.updatedAt.getTime());
  assert.deepEqual(touched.createdAt, original.createdAt);
  assert.deepEqual(touched.expiresAt, original.expiresAt);
  assert.deepEqual(await row(second.sessionId), other);
  // At or beyond either hard boundary, qualifying activity cannot revive the session.
  for (const clocks of [
    [now + ' - INTERVAL 7 DAY', now, future],
    [yesterday, now + ' - INTERVAL 24 HOUR', future],
    [yesterday, recent, now],
    [yesterday, now + ' + INTERVAL 1 HOUR', future],
    [yesterday, now + ' - INTERVAL 3 DAY', future],
  ] as const) {
    await setClock(...clocks);
    const before = await row(first.sessionId);
    assert.equal(await checkSessionActivity(database, first, true), false);
    assert.deepEqual(await row(first.sessionId), before);
    // The library may delete a library-expired row during inspection; keep it for the lock fixture.
    if (clocks[2] !== now) assert.equal(await inspect(firstCookie), null);
  }
  // Real held InnoDB row lock crosses the idle deadline. The caller starts
  // during the valid window and must not revive it after the wait.
  await setClock(yesterday, now + ' - INTERVAL 24 HOUR + INTERVAL 2 SECOND', future);
  const held = await database.getConnection();
  let waiting: Promise<boolean> | undefined;
  try {
    await held.beginTransaction();
    await held.execute('SELECT id FROM session WHERE id=? FOR UPDATE', [first.sessionId]);
    let settled = false;
    waiting = checkSessionActivity(database, first, true).finally(() => {
      settled = true;
    });
    await delay(200);
    assert.equal(settled, false);
    await delay(2200);
    await held.commit();
    assert.equal(await waiting, false);
  } finally {
    await held.rollback();
    held.release();
    await waiting?.catch(() => {});
  }
  const expired = await row(first.sessionId);
  assert.equal(await checkSessionActivity(database, first, true), false);
  assert.deepEqual(await row(first.sessionId), expired);
  // Revocation wins if it commits while a second check waits on the same row.
  await setClock(yesterday, recent, future);
  const revoke = await database.getConnection();
  let pending: Promise<boolean> | undefined;
  try {
    await revoke.beginTransaction();
    await revoke.execute('DELETE FROM session WHERE id=?', [first.sessionId]);
    pending = checkSessionActivity(database, first, true);
    await delay(100);
    await revoke.commit();
    assert.equal(await pending, false);
  } finally {
    await revoke.rollback();
    revoke.release();
    await pending?.catch(() => {});
  }
  assert.equal(await inspect(firstCookie), null);
  assert.ok(await inspect(secondCookie));
  assert.deepEqual(await row(second.sessionId), other);
  await database.execute('UPDATE session SET expiresAt=CURRENT_TIMESTAMP(3) WHERE id=?', [
    second.sessionId,
  ]);
  assert.equal(await inspect(secondCookie), null);
  console.log(
    'Session clock: exact expiry denial, post-lock clock, concurrent touches, passive reads, unchanged absolute deadline and revocation isolation passed',
  );
} finally {
  await database.end();
}
