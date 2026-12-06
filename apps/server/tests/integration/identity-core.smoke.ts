import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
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
  connectionLimit: 2,
});
const origin = 'https://mudra.example.invalid';
const secret = randomBytes(32).toString('hex');
const email = 'identity-core@example.invalid';
const password = 'Synthetic-only-passphrase-123';

try {
  assert.throws(() => createIdentity({ database, origin: 'http://example.invalid', secret }));
  assert.throws(() => createIdentity({ database, origin, secret: 'short' }));
  const auth = createIdentity({ database, origin, secret });
  const post = (path: string, body: object, cookie?: string, requestOrigin = origin) =>
    auth.handler(
      new Request(origin + '/api/auth/' + path, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: requestOrigin,
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify(body),
      }),
    );
  const session = (cookie: string) =>
    auth.handler(new Request(origin + '/api/auth/get-session', { headers: { cookie } }));
  const sign = await post('sign-up/email', { name: 'Synthetic', email, password });
  assert.equal(sign.status, 200);
  const cookies = sign.headers.getSetCookie();
  const sessionCookie = cookies.find((value) => value.includes('session_token='));
  assert.ok(sessionCookie);
  assert.match(sessionCookie, /;\s*Secure(?:;|$)/i);
  assert.match(sessionCookie, /;\s*HttpOnly(?:;|$)/i);
  assert.match(sessionCookie, /;\s*SameSite=Lax(?:;|$)/i);
  assert.match(sessionCookie, /;\s*Path=\/(?:;|$)/i);
  assert.doesNotMatch(sessionCookie, /;\s*Domain=/i);
  const cookie = cookies.map((value) => value.split(';')[0]).join('; ');
  const current = await (await session(cookie)).json();
  assert.equal(current.user.email, email);
  assert.equal(current.user.emailVerified, false);
  const [rows] = await database.query<RowDataPacket[]>(
    'SELECT expiresAt, createdAt FROM session WHERE userId = ?',
    [current.user.id],
  );
  assert.equal(rows.length, 1);
  const expires = new Date(rows[0]?.expiresAt).getTime();
  const created = new Date(rows[0]?.createdAt).getTime();
  assert.ok(Math.abs(expires - created - 7 * 24 * 60 * 60 * 1000) < 5000);
  const crossOrigin = await post('sign-out', {}, cookie, 'https://foreign.example.invalid');
  assert.ok(crossOrigin.status >= 400 && crossOrigin.status < 500);
  assert.equal((await (await session(cookie)).json()).user.email, email);
  const badPassword = await post('sign-in/email', { email, password: 'Incorrect-password' });
  assert.ok(badPassword.status >= 400 && badPassword.status < 500);
  assert.equal((await post('sign-out', {}, cookie)).status, 200);
  assert.equal(await (await session(cookie)).json(), null);
  const login = await post('sign-in/email', { email, password });
  assert.equal(login.status, 200);
  const fresh = login.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  assert.equal((await (await session(fresh)).json()).user.email, email);
  const freshSession = await (await session(fresh)).json();
  const identity = { sessionId: freshSession.session.id, userId: current.user.id };
  assert.equal(await checkSessionActivity(database, identity, false), true);
  const wrongOwner = { ...identity, userId: 'not-the-session-owner' };
  assert.equal(await checkSessionActivity(database, wrongOwner, true), false);
  await database.execute(
    `UPDATE session SET createdAt = CURRENT_TIMESTAMP(3) - INTERVAL 2 DAY,
     updatedAt = CURRENT_TIMESTAMP(3) - INTERVAL 23 HOUR WHERE id = ?`,
    [identity.sessionId],
  );
  const readClock = async () => {
    const [clock] = await database.execute<RowDataPacket[]>(
      'SELECT updatedAt, expiresAt FROM session WHERE id = ?',
      [identity.sessionId],
    );
    return clock[0];
  };
  const before = await readClock();
  assert.equal((await (await session(fresh)).json()).user.email, email);
  assert.deepEqual(await readClock(), before);
  assert.equal(await checkSessionActivity(database, identity, false), true);
  assert.deepEqual(await readClock(), before);
  assert.equal(await checkSessionActivity(database, identity, true), true);
  const after = await readClock();
  assert.ok(new Date(after?.updatedAt).getTime() > new Date(before?.updatedAt).getTime());
  assert.deepEqual(after?.expiresAt, before?.expiresAt);
  await database.execute(
    'UPDATE session SET updatedAt = CURRENT_TIMESTAMP(3) - INTERVAL 25 HOUR WHERE id = ?',
    [identity.sessionId],
  );
  assert.equal(await checkSessionActivity(database, identity, true), false);
  const idle = await readClock();
  assert.equal(await checkSessionActivity(database, identity, false), false);
  assert.deepEqual(await readClock(), idle);
  console.log('Session activity: passive read, touch, idle rejection and expiry cap passed');
  await database.query('UPDATE session SET expiresAt = ? WHERE userId = ?', [
    new Date(Date.now() - 60000),
    current.user.id,
  ]);
  assert.equal(await (await session(fresh)).json(), null);
  console.log('Identity core: secure cookies, origin, lifetime, login and revocation passed');
} finally {
  await database.end();
}
