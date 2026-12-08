import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';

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
  connectionLimit: 6,
};
const database = createPool(options);
const locks = createLockPool(options);
const origin = 'https://mudra.example.invalid';
const secret = randomBytes(32).toString('hex');
const password = 'Synthetic-profile-password-123';
const auth = createIdentity({ database, origin, secret });
const identity = createIdentityComposition({
  database,
  locks,
  origin,
  secret,
  gateKey: randomBytes(32),
  rateKey: randomBytes(32),
  csrfKey: randomBytes(32),
  transport: async () => 'accepted',
});
const server = createApp(async () => {}, identity.router).listen(0, '127.0.0.1');
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');

async function denied(response: Response, status: number, code: string) {
  assert.equal(response.status, status);
  const body = await response.json();
  assert.deepEqual(Object.keys(body), ['error']);
  assert.equal(body.error.code, code);
  assert.equal(body.error.requestId, response.headers.get('x-request-id'));
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.getSetCookie().length, 0);
}

try {
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = 'http://127.0.0.1:' + address.port;
  const me = base + '/api/v1/me';
  const postLibrary = (path: string, value: object) =>
    auth.handler(
      new Request(origin + '/api/auth/' + path, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify(value),
      }),
    );
  async function fixture(label: string) {
    const email = label + '@profile.example.invalid';
    const signup = await postLibrary('sign-up/email', {
      name: 'Original ' + label,
      email,
      password,
    });
    assert.equal(signup.status, 200);
    const cookie = cookieFrom(signup);
    const response = await fetch(base + '/api/auth/get-session', {
      headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
    });
    const session = (await response.json()).data;
    const [sessions] = await database.execute<RowDataPacket[]>(
      'SELECT id FROM session WHERE userId = ?',
      [session.user.id],
    );
    return {
      cookie,
      email,
      userId: session.user.id as string,
      sessionId: sessions[0]?.id as string,
      csrf: session.csrfToken as string,
    };
  }
  async function read(cookie: string) {
    const response = await fetch(me, { headers: { cookie } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(response.headers.getSetCookie().length, 0);
    return (await response.json()).data;
  }
  const patch = (
    account: { cookie: string; csrf: string },
    value: unknown,
    extra: Record<string, string> = {},
  ) =>
    fetch(me, {
      method: 'PATCH',
      headers: {
        cookie: account.cookie,
        origin,
        'x-mudra-csrf': account.csrf,
        'content-type': 'application/json',
        ...extra,
      },
      body: JSON.stringify(value),
    });
  async function clock(sessionId: string) {
    const [rows] = await database.execute<RowDataPacket[]>(
      'SELECT createdAt, updatedAt, expiresAt FROM session WHERE id = ?',
      [sessionId],
    );
    return rows[0];
  }

  const owner = await fixture('owner');
  const other = await fixture('other');
  const google = await fixture('google');
  // A Google-only fixture exercises the profile projection without live credentials.
  await database.execute("UPDATE account SET providerId='google', password=NULL WHERE userId=?", [
    google.userId,
  ]);
  await database.execute('UPDATE `user` SET emailVerified=1 WHERE id IN (?, ?)', [
    owner.userId,
    google.userId,
  ]);
  await database.execute(
    "INSERT INTO account (id, accountId, providerId, userId, updatedAt) VALUES (?, ?, 'google', ?, CURRENT_TIMESTAMP(3))",
    [randomUUID(), 'synthetic-profile-google-subject', owner.userId],
  );

  await denied(await fetch(me), 401, 'AUTHENTICATION_REQUIRED');
  await denied(
    await fetch(me, { headers: { cookie: 'guest_session=synthetic' } }),
    401,
    'AUTHENTICATION_REQUIRED',
  );
  const before = await clock(owner.sessionId);
  assert.deepEqual(await read(owner.cookie), {
    id: owner.userId,
    name: 'Original owner',
    email: owner.email,
    emailVerified: true,
    signInMethods: ['emailPassword', 'google'],
    canChangePassword: true,
  });
  assert.equal((await read(other.cookie)).canChangePassword, false);
  assert.deepEqual((await read(google.cookie)).signInMethods, ['google']);
  assert.equal((await read(google.cookie)).canChangePassword, false);

  await denied(
    await patch(owner, { name: 'Injected' }, { origin: 'https://other.example.invalid' }),
    403,
    'INVALID_ORIGIN',
  );
  await denied(
    await patch(owner, { name: 'Injected' }, { 'x-mudra-csrf': other.csrf }),
    403,
    'CSRF_INVALID',
  );
  const secondSession = await postLibrary('sign-in/email', { email: owner.email, password });
  assert.equal(secondSession.status, 200);
  await denied(
    await patch({ ...owner, cookie: cookieFrom(secondSession) }, { name: 'Injected' }),
    403,
    'CSRF_INVALID',
  );
  await denied(await patch(owner, { name: 'Injected', id: other.userId }), 400, 'INVALID_REQUEST');
  await denied(
    await patch(owner, { name: 'Injected', email: other.email }),
    400,
    'INVALID_REQUEST',
  );
  await denied(await patch(owner, { name: '  ' }), 400, 'INVALID_REQUEST');
  await denied(await patch(owner, { name: 'X'.repeat(121) }), 400, 'INVALID_REQUEST');
  await denied(
    await patch(owner, { name: 'Injected' }, { 'content-type': 'text/plain' }),
    415,
    'UNSUPPORTED_MEDIA',
  );
  await denied(await patch(owner, { name: 'X'.repeat(8500) }), 413, 'REQUEST_TOO_LARGE');
  await denied(
    await fetch(me + '?id=' + other.userId, { headers: { cookie: owner.cookie } }),
    400,
    'INVALID_REQUEST',
  );
  const wrongMethod = await fetch(me, { method: 'POST' });
  assert.equal(wrongMethod.headers.get('allow'), 'GET, PATCH');
  await denied(wrongMethod, 405, 'INVALID_METHOD');
  assert.equal((await fetch(me + '/', { headers: { cookie: owner.cookie } })).status, 404);

  const updated = await patch(owner, { name: '  Updated owner  ' });
  assert.equal(updated.status, 200);
  assert.deepEqual((await updated.json()).data, await read(owner.cookie));
  assert.equal((await read(owner.cookie)).name, 'Updated owner');
  assert.equal((await read(other.cookie)).name, 'Original other');
  assert.deepEqual(await clock(owner.sessionId), before);
  assert.equal((await patch(other, { name: 'Updated unverified' })).status, 200);
  assert.equal((await patch(google, { name: 'Updated Google-only' })).status, 200);

  await database.execute(
    'UPDATE session SET createdAt = CURRENT_TIMESTAMP(3) - INTERVAL 2 DAY, updatedAt = CURRENT_TIMESTAMP(3) - INTERVAL 25 HOUR WHERE id = ?',
    [other.sessionId],
  );
  await denied(
    await fetch(me, { headers: { cookie: other.cookie } }),
    401,
    'AUTHENTICATION_REQUIRED',
  );
  await denied(await patch(other, { name: 'Idle write' }), 401, 'AUTHENTICATION_REQUIRED');
  await database.execute('DELETE FROM session WHERE id = ?', [google.sessionId]);
  await denied(await patch(google, { name: 'Revoked write' }), 401, 'AUTHENTICATION_REQUIRED');

  // Hold the user row until an otherwise valid session expires during the update.
  const waiting = await fixture('waiting');
  const blocker = await database.getConnection();
  let pending: Promise<Response> | undefined;
  try {
    await database.execute(
      'UPDATE session SET expiresAt = CURRENT_TIMESTAMP(3) + INTERVAL 3 SECOND WHERE id = ?',
      [waiting.sessionId],
    );
    await blocker.beginTransaction();
    await blocker.execute('SELECT id FROM `user` WHERE id = ? FOR UPDATE', [waiting.userId]);
    pending = patch(waiting, { name: 'Expired in queue' });
    await new Promise((resolve) => setTimeout(resolve, 3200));
  } finally {
    await blocker.rollback();
    blocker.release();
  }
  assert.ok(pending);
  await denied(await pending, 401, 'AUTHENTICATION_REQUIRED');
  const [waitingUser] = await database.execute<RowDataPacket[]>(
    'SELECT name FROM `user` WHERE id = ?',
    [waiting.userId],
  );
  assert.equal(waitingUser[0]?.name, 'Original waiting');

  let limited = false;
  for (let i = 0; i < 61; i++) {
    const response = await patch(
      owner,
      { name: 'Quota profile' },
      { 'x-forwarded-for': '192.0.2.' + i },
    );
    if (response.status === 429) {
      assert.ok(Number(response.headers.get('retry-after')) > 0);
      await denied(response, 429, 'RATE_LIMIT');
      limited = true;
      break;
    }
    assert.equal(response.status, 200);
  }
  assert.equal(limited, true, 'The durable peer quota must ignore forwarding headers');
  assert.deepEqual(await clock(owner.sessionId), before);
  console.log('Profile HTTP: owned DTO, name-only updates, exact sessions, clock and quota passed');
} finally {
  await identity.stopAndDrain(5000);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
