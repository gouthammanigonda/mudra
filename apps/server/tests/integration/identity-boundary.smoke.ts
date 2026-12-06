import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createIdentityBoundary } from '../../src/domains/identity/http-boundary.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';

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
const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
const limiter = createRateLimiter(database, randomBytes(32));
const boundary = createIdentityBoundary({
  auth,
  database,
  origin,
  // Synthetic limits only; production policy wiring is a separate acceptance task.
  admit: (action, ip) =>
    limiter.consume({ name: 'boundary-smoke', limit: 20, windowSeconds: 86400 }, [action, ip]),
});
const email = 'boundary-smoke@example.invalid';
const password = 'Synthetic-only-passphrase-123';
const ip = '192.0.2.12';
const post = (path: string, body: object, cookie?: string, requestOrigin = origin) =>
  boundary(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: requestOrigin,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
    ip,
  );
const session = (cookie: string) =>
  boundary(new Request(origin + '/api/auth/get-session', { headers: { cookie } }), ip);

try {
  assert.equal((await post('delete-user', {})).status, 404);
  assert.equal(
    (
      await post(
        'sign-up/email',
        { name: 'Synthetic', email, password },
        undefined,
        'https://foreign.example.invalid',
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await post('sign-up/email', {
        name: 'Synthetic',
        email,
        password,
        callbackURL: 'https://foreign.example.invalid',
      })
    ).status,
    400,
  );
  const signup = await post('sign-up/email', { name: 'Synthetic', email, password });
  assert.equal(signup.status, 200);
  const payload = await signup.json();
  assert.deepEqual(Object.keys(payload), ['user']);
  assert.deepEqual(Object.keys(payload.user).sort(), ['email', 'emailVerified', 'id', 'name']);
  assert.equal(payload.user.email, email);
  const cookie = signup.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  assert.ok(cookie.includes('session_token'));
  const result = await session(cookie);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('cache-control'), 'private, no-store');
  const current = await result.json();
  assert.deepEqual(Object.keys(current.session), ['expiresAt']);
  assert.equal(current.user.id, payload.user.id);
  assert.equal((await post('sign-in/email', { email, password: 'incorrect' })).status, 401);
  await database.execute(
    `UPDATE session SET createdAt = CURRENT_TIMESTAMP(3) - INTERVAL 2 DAY,
     updatedAt = CURRENT_TIMESTAMP(3) - INTERVAL 25 HOUR WHERE userId = ?`,
    [payload.user.id],
  );
  assert.equal(await (await session(cookie)).json(), null);
  assert.equal((await post('sign-out', {}, cookie)).status, 200);
  const denied = createIdentityBoundary({
    auth,
    database,
    origin,
    admit: async () => ({ allowed: false, retryAfterSeconds: 30 }),
  });
  const blocked = await denied(new Request(origin + '/api/auth/get-session'), ip);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '30');
  console.log('HTTP boundary: allowlist, origin, token-free projection, idle and rate gate passed');
} finally {
  await database.end();
}
