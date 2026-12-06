import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';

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
const key = randomBytes(32);
const csrf = createAccountCsrf({ database, origin, auth, key });
const password = 'Synthetic-only-passphrase-123';
const email = 'csrf-account@example.invalid';
const post = (path: string, body: object, cookie?: string) =>
  auth.handler(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((v) => v.split(';')[0])
    .join('; ');
const bootstrap = (cookie: string, header = 'bootstrap', suppliedOrigin = origin) =>
  csrf.bootstrap(
    new Request(origin + '/api/auth/get-session', {
      headers: { cookie, origin: suppliedOrigin, 'x-mudra-csrf': header },
    }),
  );
const authorize = (cookie: string, token: string, suppliedOrigin = origin) =>
  csrf.authorize(
    new Request(origin + '/api/auth/verification/request', {
      method: 'POST',
      headers: { cookie, origin: suppliedOrigin, 'x-mudra-csrf': token },
    }),
  );

try {
  const signup = await post('sign-up/email', { email, name: 'Synthetic', password });
  assert.equal(signup.status, 200);
  const first = cookieFrom(signup);
  const userId = (await signup.json()).user.id as string;
  const secondLogin = await post('sign-in/email', { email, password });
  assert.equal(secondLogin.status, 200);
  const second = cookieFrom(secondLogin);
  const otherSignup = await post('sign-up/email', {
    email: 'csrf-other@example.invalid',
    name: 'Synthetic',
    password,
  });
  assert.equal(otherSignup.status, 200);
  const other = cookieFrom(otherSignup);
  const firstProof = await bootstrap(first);
  const secondProof = await bootstrap(second);
  const otherProof = await bootstrap(other);
  assert.ok(firstProof && secondProof && otherProof);
  assert.equal(firstProof.length, 43);
  assert.ok(firstProof !== secondProof && firstProof !== otherProof && secondProof !== otherProof);
  const firstResult = await authorize(first, firstProof);
  assert.equal(firstResult.kind, 'authorized');
  assert.ok(firstResult.kind === 'authorized' && firstResult.account.userId === userId);
  assert.equal((await authorize(second, firstProof)).kind, 'csrf');
  assert.equal((await authorize(other, firstProof)).kind, 'csrf');
  assert.equal((await authorize('', firstProof)).kind, 'unauthenticated');
  assert.equal((await authorize(first, 'bootstrap')).kind, 'csrf');
  assert.equal((await authorize(first, firstProof + ',' + firstProof)).kind, 'csrf');
  assert.equal(
    (await authorize(first, firstProof, 'https://foreign.example.invalid')).kind,
    'origin',
  );
  assert.equal(await bootstrap(first, 'bootstrap', 'https://foreign.example.invalid'), null);
  assert.equal(await bootstrap(first, 'missing'), null);
  const rotated = createAccountCsrf({ database, origin, auth, key: randomBytes(32) });
  const request = new Request(origin + '/api/auth/verification/request', {
    method: 'POST',
    headers: { cookie: first, origin, 'x-mudra-csrf': firstProof },
  });
  assert.equal((await rotated.authorize(request)).kind, 'csrf');
  // No passive bootstrap or authorization call can renew an idle clock.
  const [before] = await database.execute<RowDataPacket[]>(
    'SELECT updatedAt FROM session WHERE id = ?',
    [firstResult.kind === 'authorized' ? firstResult.account.sessionId : ''],
  );
  assert.equal(await bootstrap(first), firstProof);
  assert.equal((await authorize(first, firstProof)).kind, 'authorized');
  const [after] = await database.execute<RowDataPacket[]>(
    'SELECT updatedAt FROM session WHERE id = ?',
    [firstResult.kind === 'authorized' ? firstResult.account.sessionId : ''],
  );
  assert.deepEqual(after, before);
  assert.equal((await post('sign-out', {}, first)).status, 200);
  assert.equal((await authorize(first, firstProof)).kind, 'unauthenticated');
  assert.equal(await bootstrap(first), null);
  await database.execute(
    'UPDATE session SET createdAt = CURRENT_TIMESTAMP(3) - INTERVAL 2 DAY, updatedAt = CURRENT_TIMESTAMP(3) - INTERVAL 25 HOUR WHERE userId = ?',
    [userId],
  );
  assert.equal((await authorize(second, secondProof)).kind, 'unauthenticated');
  assert.equal(await bootstrap(second), null);
  assert.equal((await authorize(other, otherProof)).kind, 'authorized');
  console.log(
    'Account CSRF: real session binding, cross-session/user denial, origin/header, key rotation, idle/revoked denial and passive clock passed',
  );
} finally {
  await database.end();
}
