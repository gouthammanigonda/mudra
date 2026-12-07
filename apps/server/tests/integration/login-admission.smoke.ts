import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { createLoginAdmission } from '../../src/domains/identity/login-admission.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { createCoreAdmission } from '../../src/domains/identity/core-admission.js';
import { createCoreHttpBoundary } from '../../src/domains/identity/core-http-boundary.js';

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

try {
  const limiter = createRateLimiter(database, randomBytes(32));
  const admit = createLoginAdmission(limiter);
  const ip = '192.0.2.41';
  const email = 'policy@example.invalid';
  const slots = await Promise.all(Array.from({ length: 10 }, () => admit(ip, email)));
  assert.equal(slots.filter((slot) => slot.allowed).length, 5);
  const successful = slots.find((slot) => slot.allowed);
  assert.ok(successful?.releaseOnSuccess);
  await successful.releaseOnSuccess();
  await successful.releaseOnSuccess();
  const replacement = await admit(ip, email.toUpperCase());
  assert.equal(replacement.allowed, true);
  assert.equal((await admit(ip, email)).allowed, false);
  assert.equal((await admit('192.0.2.42', email)).allowed, true);
  assert.equal((await admit(ip, 'other@example.invalid')).allowed, true);
  for (let i = 0; i < 30; i++) {
    const result = await admit('192.0.2.43', 'user' + i + '@example.invalid');
    assert.equal(result.allowed, true);
    await result.releaseOnSuccess?.();
  }
  assert.equal((await admit('192.0.2.43', email)).allowed, false);
  await assert.rejects(admit('invalid', email));

  const origin = 'https://mudra.example.invalid';
  const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
  const csrf = createAccountCsrf({ database, origin, auth, key: randomBytes(32) });
  const boundary = createCoreHttpBoundary({
    auth,
    origin,
    csrf,
    signupVerification: async () => {},
    admit: createCoreAdmission(limiter),
  });
  const password = 'Synthetic-only-passphrase-123';
  const account = 'login-admission@example.invalid';
  const post = (path: string, body: object) =>
    boundary(
      new Request(origin + '/api/auth/' + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, 'x-mudra-csrf': 'bootstrap' },
        body: JSON.stringify(body),
      }),
      '192.0.2.44',
    );
  const signup = await post('sign-up/email', { name: 'Synthetic', email: account, password });
  assert.equal(signup.status, 200);
  for (let i = 0; i < 6; i++) {
    assert.equal((await post('sign-in/email', { email: account, password })).status, 200);
  }
  for (let i = 0; i < 5; i++) {
    const result = await post('sign-in/email', { email: account, password: 'incorrect' });
    assert.equal(result.status, 401);
  }
  const blocked = await post('sign-in/email', { email: account, password });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  console.log(
    'Login admission: concurrent reservations, success refunds, IP cap and HTTP gate passed',
  );
} finally {
  await database.end();
}
