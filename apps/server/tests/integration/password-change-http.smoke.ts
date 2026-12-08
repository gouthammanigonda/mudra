import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createCoreHttpBoundary } from '../../src/domains/identity/core-http-boundary.js';
import { createCoreAdmission } from '../../src/domains/identity/core-admission.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { createPasswordChangeAdmission } from '../../src/domains/identity/password-change-admission.js';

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
const rateKey = randomBytes(32);
const auth = createIdentity({ database, origin, secret });
const identity = createIdentityComposition({
  database,
  locks,
  origin,
  secret,
  gateKey: randomBytes(32),
  rateKey,
  csrfKey: randomBytes(32),
  transport: async () => 'accepted',
});
const server = createApp(async () => {}, identity.router).listen(0, '127.0.0.1');
const original = 'Synthetic-only-password-123';
const replacement = 'Synthetic-only-password-456';
const body = { currentPassword: original, newPassword: replacement };
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
const postLibrary = (path: string, payload: object) =>
  auth.handler(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  );
const rawSession = async (cookie: string) =>
  (
    await auth.handler(new Request(origin + '/api/auth/get-session', { headers: { cookie } }))
  ).json();

try {
  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const base = 'http://127.0.0.1:' + addr.port + '/api/auth/';
  const read = (cookie: string) =>
    fetch(base + 'get-session', { headers: { cookie, 'x-mudra-csrf': 'bootstrap' } });
  async function fixture(name: string, verified = true) {
    const email = name + '@example.invalid';
    const signup = await postLibrary('sign-up/email', {
      email,
      name: 'Synthetic',
      password: original,
    });
    assert.equal(signup.status, 200);
    const first = cookieFrom(signup);
    const session = await rawSession(first);
    const userId = session.user.id as string;
    if (verified) await database.execute('UPDATE `user` SET emailVerified=1 WHERE id=?', [userId]);
    const login = await postLibrary('sign-in/email', { email, password: original });
    assert.equal(login.status, 200);
    const second = cookieFrom(login);
    const proof = (await (await read(first)).json()).data.csrfToken as string;
    assert.match(proof, /^[A-Za-z0-9_-]{43}$/);
    return { email, userId, sessionId: session.session.id as string, first, second, proof };
  }
  const change = (
    cookie: string,
    proof: string,
    payload: object = body,
    headers: Record<string, string> = {},
  ) =>
    fetch(base + 'change-password', {
      method: 'POST',
      headers: {
        cookie,
        'x-mudra-csrf': proof,
        origin,
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(payload),
    });
  async function denied(response: Response, status: number, code: string) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.getSetCookie().length, 0);
    const error = await response.json();
    assert.deepEqual(Object.keys(error), ['error']);
    assert.equal(error.error.code, code);
    assert.equal(error.error.requestId, response.headers.get('x-request-id'));
    if (status === 429) assert.ok(Number(response.headers.get('retry-after')) > 0);
  }
  const f = await fixture('change-http-main');
  const other = await fixture('change-http-other');
  const unverified = await fixture('change-http-unverified', false);
  const clock = async () => {
    const [rows] = await database.execute<RowDataPacket[]>(
      'SELECT createdAt,updatedAt,expiresAt FROM session WHERE id=?',
      [f.sessionId],
    );
    return rows[0];
  };
  const expired = await fixture('change-http-expired');
  await database.execute(
    'UPDATE session SET createdAt=CURRENT_TIMESTAMP(3)-INTERVAL 2 DAY,updatedAt=CURRENT_TIMESTAMP(3)-INTERVAL 24 HOUR WHERE id=?',
    [expired.sessionId],
  );
  await denied(await change(expired.first, expired.proof), 401, 'AUTHENTICATION_REQUIRED');

  // A synthetic provider-only account has no password to change.
  const providerOnly = await fixture('change-http-provider-only');
  await database.execute(
    "UPDATE account SET providerId='google',password=NULL WHERE userId=?",
    [providerOnly.userId],
  );
  const providerAttempt = await change(providerOnly.first, providerOnly.proof);
  await denied(providerAttempt, 403, 'ACCOUNT_ACTION_UNAVAILABLE');

  const initial = await clock();
  await denied(await change('', f.proof), 401, 'AUTHENTICATION_REQUIRED');
  await denied(await change(f.first, 'bootstrap'), 403, 'CSRF_INVALID');
  await denied(await change(other.first, f.proof), 403, 'CSRF_INVALID');
  await denied(
    await change(f.first, f.proof, body, { origin: 'https://foreign.example.invalid' }),
    403,
    'INVALID_ORIGIN',
  );
  await denied(
    await change(f.first, f.proof, { ...body, userId: other.userId }),
    400,
    'INVALID_REQUEST',
  );
  await denied(
    await change(f.first, f.proof, { ...body, revokeOtherSessions: false }),
    400,
    'INVALID_REQUEST',
  );
  await denied(
    await change(f.first, f.proof, { ...body, newPassword: 'short' }),
    400,
    'INVALID_REQUEST',
  );
  await denied(
    await change(f.first, f.proof, body, { 'content-type': 'text/plain' }),
    415,
    'UNSUPPORTED_MEDIA',
  );
  await denied(
    await change(f.first, f.proof, { ...body, newPassword: 'x'.repeat(9000) }),
    413,
    'REQUEST_TOO_LARGE',
  );
  await denied(
    await fetch(base + 'change-password', { headers: { cookie: f.first } }),
    405,
    'INVALID_METHOD',
  );
  await denied(await change(unverified.first, unverified.proof), 403, 'ACCOUNT_ACTION_UNAVAILABLE');
  await denied(
    await fetch(base + 'set-password', { method: 'POST', headers: { origin } }),
    404,
    'RESOURCE_UNAVAILABLE',
  );
  assert.deepEqual(await clock(), initial);

  // Four failures then a correct change. The confirmed success refunds only its reservation.
  for (let i = 0; i < 4; i++) {
    await denied(
      await change(f.first, f.proof, { ...body, currentPassword: 'incorrect-password' }),
      401,
      'INVALID_CREDENTIALS',
    );
  }
  assert.deepEqual(await clock(), initial);
  const changed = await change(f.first, f.proof);
  assert.equal(changed.status, 200);
  assert.deepEqual(await changed.json(), { data: { success: true } });
  assert.equal(changed.headers.getSetCookie().length, 1);
  const nextCookie = cookieFrom(changed);
  assert.ok(nextCookie);
  assert.equal(await rawSession(f.first), null);
  assert.equal(await rawSession(f.second), null);
  const next = (await (await read(nextCookie)).json()).data;
  assert.equal(next.user.id, f.userId);
  assert.notEqual(next.csrfToken, f.proof);
  await denied(await change(nextCookie, f.proof), 403, 'CSRF_INVALID');
  await denied(await change(f.first, f.proof), 401, 'AUTHENTICATION_REQUIRED');
  assert.ok(await rawSession(other.first));
  await denied(
    await change(nextCookie, next.csrfToken, { ...body, currentPassword: 'incorrect-password' }),
    401,
    'INVALID_CREDENTIALS',
  );
  await denied(
    await change(nextCookie, next.csrfToken, {
      currentPassword: replacement,
      newPassword: original,
    }),
    429,
    'RATE_LIMIT',
  );
  assert.equal(
    (await postLibrary('sign-in/email', { email: f.email, password: replacement })).status,
    200,
  );
  assert.ok(
    (await postLibrary('sign-in/email', { email: f.email, password: original })).status >= 400,
  );

  // Independent durable quota: concurrent reservations, refund once, peer cap, restart persistence.
  const admit = createPasswordChangeAdmission(createRateLimiter(database, rateKey));
  const peer = '192.0.2.231';
  const attempts = await Promise.all(Array.from({ length: 8 }, () => admit(peer, other.userId)));
  assert.equal(attempts.filter((value) => value.allowed).length, 5);
  const reserved = attempts.find((value) => value.allowed);
  assert.ok(reserved?.releaseOnSuccess);
  await reserved.releaseOnSuccess();
  await reserved.releaseOnSuccess();
  assert.equal((await admit(peer, other.userId)).allowed, true);
  assert.equal((await admit(peer, other.userId)).allowed, false);
  for (let i = 0; i < 20; i++)
    assert.equal((await admit(peer, 'synthetic-scope-' + i)).allowed, true);
  const restarted = createPasswordChangeAdmission(createRateLimiter(database, rateKey));
  assert.equal((await restarted(peer, 'new-scope')).allowed, false);
  assert.equal((await restarted('192.0.2.232', other.userId)).allowed, true);
  // Inject loss of the mutation result after a real database commit.
  // The boundary must not return a success envelope or a replacement cookie.
  const ambiguous = await fixture('change-http-ambiguous');
  const limiter = createRateLimiter(database, rateKey);
  const bridge = createRecoveryBridge({
    database,
    locks,
    origin,
    secret,
    gateKey: randomBytes(32),
  });
  const ambiguousReset = await bridge.issue(ambiguous.userId, 'RESET_PASSWORD');
  assert.ok(ambiguousReset);
  const boundary = createCoreHttpBoundary({
    origin,
    auth,
    csrf: identity.csrf,
    signupVerification: async () => {},
    admit: createCoreAdmission(limiter),
    passwordChange: {
      admit: createPasswordChangeAdmission(limiter),
      bridge: {
        async changePassword(...args) {
          const result = await bridge.changePassword(...args);
          assert.equal(result.kind, 'changed');
          throw new Error('Synthetic lost result after commit');
        },
      },
    },
  });
  const request = new Request(origin + '/api/auth/change-password', {
    method: 'POST',
    headers: {
      origin,
      cookie: ambiguous.first,
      'content-type': 'application/json',
      'x-mudra-csrf': ambiguous.proof,
    },
    body: JSON.stringify(body),
  });
  const uncertainPeer = '192.0.2.233';
  await denied(await boundary(request, uncertainPeer), 503, 'TEMPORARY_UNAVAILABLE');
  assert.equal(await rawSession(ambiguous.first), null);
  assert.equal(await rawSession(ambiguous.second), null);
  assert.equal(await bridge.reset(ambiguous.userId, ambiguousReset, original), false);
  assert.equal(
    (await postLibrary('sign-in/email', { email: ambiguous.email, password: replacement })).status,
    200,
  );
  const oldCredential = await postLibrary('sign-in/email', {
    email: ambiguous.email,
    password: original,
  });
  assert.ok(oldCredential.status >= 400);
  // An uncertain outcome retains the reservation, rather than refunding it.
  const afterUncertain = await Promise.all(
    Array.from({ length: 5 }, () => admit(uncertainPeer, ambiguous.userId)),
  );
  assert.equal(afterUncertain.filter((value) => value.allowed).length, 4);
  console.log('Password change HTTP: provider-only, expiry and lost-result reconciliation passed');

  assert.equal(await identity.stopAndDrain(5000), true);
  await denied(await change(other.first, other.proof), 503, 'TEMPORARY_UNAVAILABLE');
  console.log(
    'Password change HTTP: strict input/origin/CSRF, eligibility, rotation, quota refund, peer cap, durable concurrency and shutdown passed',
  );
} finally {
  await identity.stopAndDrain(5000);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
