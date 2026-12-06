import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createIdentityBoundary } from '../../src/domains/identity/http-boundary.js';
import { createIdentityRouter, normalizePeerIp } from '../../src/domains/identity/http-router.js';
import { createLoginAdmission } from '../../src/domains/identity/login-admission.js';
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
const login = createLoginAdmission(limiter);
const peers: string[] = [];
const boundary = createIdentityBoundary({
  auth,
  database,
  origin,
  admit: (action, ip, email) => {
    peers.push(ip);
    return action === 'sign-in/email'
      ? login(ip, email ?? '')
      : limiter.consume({ name: 'transport-test-only', limit: 30, windowSeconds: 900 }, [
          action,
          ip,
        ]);
  },
});
const app = createApp(async () => {}, createIdentityRouter(origin, boundary));
const server = app.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const base = 'http://127.0.0.1:' + addr.port;
  assert.equal(normalizePeerIp('::ffff:192.0.2.10'), '192.0.2.10');
  assert.equal(normalizePeerIp('2001:0db8:0:0::1'), '2001:db8::1');
  assert.throws(() => normalizePeerIp('invalid'));
  const post = (path: string, body: string, headers: Record<string, string> = {}) =>
    fetch(base + '/api/auth/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', ...headers },
      body,
    });
  assert.equal((await post('sign-up/email', 'x'.repeat(8193))).status, 413);
  assert.equal((await post('sign-up/email', '{}', { 'content-encoding': 'gzip' })).status, 415);
  assert.equal(
    (await post('sign-up/email', '{}', { origin: 'https://foreign.example.invalid' })).status,
    403,
  );
  assert.equal((await post('delete-user', '{}')).status, 404);
  const email = 'transport-smoke@example.invalid';
  const password = 'Synthetic-only-passphrase-123';
  const signup = await post(
    'sign-up/email',
    JSON.stringify({ name: 'Synthetic', email, password }),
    {
      'x-forwarded-for': '192.0.2.100',
      forwarded: 'for=192.0.2.101',
    },
  );
  assert.equal(signup.status, 200);
  assert.equal(peers.at(-1), '127.0.0.1');
  assert.deepEqual(Object.keys(await signup.json()), ['user']);
  const cookies = signup.headers.getSetCookie();
  assert.ok(cookies.some((cookie) => /session_token=.*;.*HttpOnly/i.test(cookie)));
  const cookie = cookies.map((value) => value.split(';')[0]).join('; ');
  const session = await fetch(base + '/api/auth/get-session', { headers: { cookie } });
  assert.equal(session.status, 200);
  assert.equal(session.headers.get('cache-control'), 'private, no-store');
  assert.equal((await session.json()).user.email, email);
  for (let i = 0; i < 5; i++) {
    const failed = await post('sign-in/email', JSON.stringify({ email, password: 'wrong' }), {
      'x-forwarded-for': '192.0.2.' + i,
    });
    assert.equal(failed.status, 401);
  }
  const denied = await post('sign-in/email', JSON.stringify({ email, password }), {
    'x-forwarded-for': '192.0.2.200',
  });
  assert.equal(denied.status, 429);
  assert.ok(Number(denied.headers.get('retry-after')) > 0);
  assert.ok(peers.every((peer) => peer === '127.0.0.1'));
  assert.equal((await post('sign-out', '{}', { cookie })).status, 200);
  const revoked = await fetch(base + '/api/auth/get-session', { headers: { cookie } });
  assert.equal(await revoked.json(), null);
  console.log('Express transport: body cap, origin, cookie relay, peer IP and login abuse passed');
} finally {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await database.end();
}
