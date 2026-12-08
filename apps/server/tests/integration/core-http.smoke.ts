import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';
import { createCoreAdmission } from '../../src/domains/identity/core-admission.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';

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
const recipients: string[] = [];
const identity = createIdentityComposition({
  database,
  locks,
  origin,
  secret: randomBytes(32).toString('hex'),
  gateKey: randomBytes(32),
  rateKey: randomBytes(32),
  csrfKey: randomBytes(32),
  reservationMs: 1500,
  transport: async (mail) => {
    recipients.push(mail.to);
    return 'accepted';
  },
});
const server = createApp(async () => {}, identity.router).listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = 'http://127.0.0.1:' + address.port + '/api/auth/';
  const post = (path: string, body: object, headers: Record<string, string> = {}) =>
    fetch(base + path, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'x-mudra-csrf': 'bootstrap',
        ...headers,
      },
      body: JSON.stringify(body),
    });
  const session = (cookie?: string, headers: Record<string, string> = {}) =>
    fetch(base + 'get-session', {
      headers: { 'x-mudra-csrf': 'bootstrap', ...(cookie ? { cookie } : {}), ...headers },
    });
  const check = async (response: Response, status: number, code?: string) => {
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    const body = await response.json();
    if (code) {
      assert.deepEqual(Object.keys(body), ['error']);
      assert.equal(body.error.code, code);
      assert.equal(body.error.requestId, response.headers.get('x-request-id'));
    } else assert.deepEqual(Object.keys(body), ['data']);
    return body;
  };
  const cookieFrom = (response: Response) =>
    response.headers
      .getSetCookie()
      .map((v) => v.split(';')[0])
      .join('; ');
  const email = 'core-http@example.invalid',
    password = 'Synthetic-only-passphrase-123';
  assert.deepEqual(await check(await session(), 200), { data: null });
  await check(await session(undefined, { 'x-mudra-csrf': 'wrong' }), 403, 'CSRF_INVALID');
  await check(
    await post(
      'sign-up/email',
      { name: 'Synthetic', email, password },
      { 'x-mudra-csrf': 'wrong' },
    ),
    403,
    'CSRF_INVALID',
  );
  const signup = await post('sign-up/email', { name: 'Synthetic', email, password });
  const first = cookieFrom(signup);
  const issuedCookie = signup.headers.getSetCookie().find((v) => v.includes('session_token='));
  assert.ok(issuedCookie);
  for (const attr of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Path=/'])
    assert.ok(issuedCookie.toLowerCase().includes(attr.toLowerCase()));
  assert.ok(!/;\s*domain=/i.test(issuedCookie));
  const registered = await check(signup, 200);
  for (let i = 0; i < 250 && recipients.length === 0; i++)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(recipients, [email]);
  assert.deepEqual(Object.keys(registered.data.user).sort(), [
    'email',
    'emailVerified',
    'id',
    'name',
  ]);
  assert.deepEqual(Object.keys(registered.data), ['user']);
  const uid = registered.data.user.id;
  await check(
    await post('sign-up/email', { name: 'Other', email, password }),
    400,
    'AUTHENTICATION_FAILED',
  );
  await check(
    await post('sign-up/email', { name: 'Other', email: email.toUpperCase(), password }),
    400,
    'AUTHENTICATION_FAILED',
  );
  const blocked = await post('sign-up/email', { name: 'Other', email, password });
  assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
  await check(blocked, 429, 'RATE_LIMIT');
  await check(
    await post('sign-in/email', { email, password: 'wrong' }),
    401,
    'AUTHENTICATION_FAILED',
  );
  // An ambient valid cookie must never be reused as the new login credential.
  // Failed authentication must not replace the existing cookie or touch its activity.
  const [priorFailure] = await database.execute<RowDataPacket[]>(
    'SELECT id, updatedAt, expiresAt FROM session WHERE userId=? ORDER BY id', [uid],
  );
  const failedWithCookie = await post('sign-in/email', {email,password:'wrong'}, {cookie:first});
  await check(failedWithCookie,401,'AUTHENTICATION_FAILED');
  assert.equal(failedWithCookie.headers.getSetCookie().length,0);
  const [afterFailure] = await database.execute<RowDataPacket[]>(
    'SELECT id, updatedAt, expiresAt FROM session WHERE userId=? ORDER BY id', [uid],
  );
  assert.deepEqual(afterFailure,priorFailure);
  const secondLogin = await post('sign-in/email', { email, password }, {cookie:first});
  const second = cookieFrom(secondLogin);
  await check(secondLogin, 200);
  assert.notEqual(first, second);
  const firstSession = (await check(await session(first), 200)).data;
  const secondSession = (await check(await session(second), 200)).data;
  assert.equal(firstSession.user.id, uid);
  assert.equal(secondSession.user.id, uid);
  assert.deepEqual(Object.keys(firstSession).sort(), ['csrfToken', 'session', 'user']);
  assert.deepEqual(Object.keys(firstSession.session), ['expiresAt']);
  assert.match(firstSession.csrfToken, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(firstSession.csrfToken, secondSession.csrfToken);
  const [beforeDenied] = await database.execute<RowDataPacket[]>(
    'SELECT id, updatedAt, expiresAt FROM session WHERE userId=? ORDER BY id',[uid],
  );
  await check(await session(first,{'x-mudra-csrf':'wrong'}),403,'CSRF_INVALID');
  await check(await post('verification/request',{}, {cookie:first,'x-mudra-csrf':secondSession.csrfToken}),403,'CSRF_INVALID');
  await check(await post('verification/request',{email:'other@example.invalid'}, {cookie:first,'x-mudra-csrf':firstSession.csrfToken}),400,'INVALID_REQUEST');
  const [afterDenied] = await database.execute<RowDataPacket[]>(
    'SELECT id, updatedAt, expiresAt FROM session WHERE userId=? ORDER BY id',[uid],
  );
  assert.deepEqual(afterDenied,beforeDenied);
  await check(
    await post('sign-out', {}, { cookie: first, 'x-mudra-csrf': secondSession.csrfToken }),
    403,
    'CSRF_INVALID',
  );
  await check(await post('sign-out', {}, { cookie: first }), 403, 'CSRF_INVALID');
  await check(
    await post(
      'sign-out',
      {},
      {
        cookie: first,
        'x-mudra-csrf': firstSession.csrfToken,
        origin: 'https://foreign.example.invalid',
      },
    ),
    403,
    'INVALID_ORIGIN',
  );
  const [before] = await database.execute<RowDataPacket[]>(
    'SELECT id, updatedAt FROM session WHERE userId=? ORDER BY id',
    [uid],
  );
  await check(await session(first), 200);
  const [after] = await database.execute<RowDataPacket[]>(
    'SELECT id, updatedAt FROM session WHERE userId=? ORDER BY id',
    [uid],
  );
  assert.deepEqual(after, before);
  const logout = await post(
    'sign-out',
    {},
    { cookie: first, 'x-mudra-csrf': firstSession.csrfToken },
  );
  assert.deepEqual(await check(logout, 200), { data: { success: true } });
  assert.ok(logout.headers.getSetCookie().some((v) => v.includes('Max-Age=0')));
  assert.deepEqual(await check(await session(first), 200), { data: null });
  assert.equal((await check(await session(second), 200)).data.csrfToken, secondSession.csrfToken);
  await check(await post('sign-out', {}, { cookie: first }), 200);
  await database.execute(
    'UPDATE session SET createdAt=CURRENT_TIMESTAMP(3)-INTERVAL 2 DAY,updatedAt=CURRENT_TIMESTAMP(3)-INTERVAL 25 HOUR WHERE userId=?',
    [uid],
  );
  assert.deepEqual(await check(await session(second), 200), { data: null });
  await check(await post('sign-out', {}, { cookie: second }), 200);
  assert.equal(await identity.stopAndDrain(5000), true);
  assert.deepEqual(recipients, [email]);
  // Real durable quotas under concurrent calls; independent synthetic scopes/secret.
  const admit = createCoreAdmission(createRateLimiter(database, randomBytes(32)));
  const decisions = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      admit('sign-up/email', '192.0.2.211', 'quota-' + i + '@example.invalid'),
    ),
  );
  assert.equal(decisions.filter((v) => v.allowed).length, 10);
  const addressQuota = await Promise.all(
    Array.from({ length: 5 }, (_, i) =>
      admit('sign-up/email', '192.0.2.' + (220 + i), 'same-quota@example.invalid'),
    ),
  );
  assert.equal(addressQuota.filter((v) => v.allowed).length, 3);
  console.log(
    'Core auth HTTP: safe envelopes, bootstrap, multiple sessions, logout isolation, idle clock, cookie attributes, duplicate signup and durable quota passed',
  );
} finally {
  await identity.stopAndDrain(5000);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
