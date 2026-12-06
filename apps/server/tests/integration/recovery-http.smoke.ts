import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool as createLockPool } from 'mysql2';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createIdentityTokenGate } from '../../src/domains/identity/token-gate.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import {
  createRecoveryDelivery,
  type RecoveryMail,
} from '../../src/domains/identity/recovery-delivery.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { createRecoveryAdmission } from '../../src/domains/identity/recovery-admission.js';
import { createRecoveryRequest } from '../../src/domains/identity/recovery-request.js';
import { createRecoveryHttpBoundary } from '../../src/domains/identity/recovery-http-boundary.js';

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
const key = randomBytes(32);
const auth = createIdentity({ database, origin, secret });
const gate = createIdentityTokenGate(database, key);
const bridge = createRecoveryBridge({ database, locks, origin, secret, gateKey: key });
const limiter = createRateLimiter(database, randomBytes(32));
const sent: RecoveryMail[] = [];
const deliver = createRecoveryDelivery({
  origin,
  gate,
  transport: async (mail) => {
    sent.push(mail);
    return 'accepted';
  },
});
const requests = createRecoveryRequest({
  database,
  admit: createRecoveryAdmission(limiter),
  bridge,
  deliver,
  reservationMs: 2000,
});
const boundary = createRecoveryHttpBoundary({ origin, gate, bridge, request: requests, limiter });
const email = 'recovery-http@example.invalid';
const password = 'Synthetic-only-passphrase-123';
const replacement = 'Synthetic-only-passphrase-456';
const post = (path: string, body: object, cookie?: string) =>
  auth.handler(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );
const call = (
  path: string,
  body: object,
  ip = '192.0.2.160',
  overrides: Record<string, string> = {},
) =>
  boundary(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'x-mudra-csrf': 'bootstrap',
        ...overrides,
      },
      body: JSON.stringify(body),
    }),
    ip,
  );
const check = async (response: Response, status: number, code?: string) => {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.has('set-cookie'), false);
  const result = await response.json();
  if (code) {
    assert.equal(result.error.code, code);
    assert.equal(result.error.requestId, response.headers.get('x-request-id'));
  }
  return result;
};
try {
  const signup = await post('sign-up/email', { name: 'Synthetic', email, password });
  assert.equal(signup.status, 200);
  const user = (await signup.json()).user.id as string;
  const cookie = signup.headers
    .getSetCookie()
    .map((v) => v.split(';')[0])
    .join('; ');
  assert.deepEqual(await check(await call('recovery/request', { email }), 202), {
    data: { accepted: true },
  });
  assert.deepEqual(
    await check(await call('recovery/request', { email: 'unknown-http@example.invalid' }), 202),
    { data: { accepted: true } },
  );
  assert.equal(await requests.stopAndDrain(5000), true);
  assert.equal(sent.length, 1);
  const url = new URL(sent[0]!.text.split('\n\n')[1]!);
  const token = new URLSearchParams(url.hash.slice(1)).get('token');
  assert.ok(token && Buffer.byteLength(token) <= 4096);
  assert.equal(url.search, '');
  assert.equal(new URLSearchParams(url.hash.slice(1)).has('userId'), false);
  await check(await call('verification/confirm', { token }), 422, 'LINK_UNAVAILABLE');
  await check(
    await call('recovery/confirm', { token, newPassword: replacement }, '192.0.2.160', {
      'x-mudra-csrf': 'wrong',
    }),
    403,
    'CSRF_INVALID',
  );
  await check(
    await call('recovery/confirm', { token, newPassword: replacement }, '192.0.2.160', {
      origin: 'https://other.example.invalid',
    }),
    403,
    'INVALID_ORIGIN',
  );
  await check(
    await call('recovery/confirm', { token, newPassword: replacement, userId: user }),
    400,
    'INVALID_REQUEST',
  );
  assert.equal(await gate.resolveCurrentUser('RESET_PASSWORD', token), user);
  const resetResults = await Promise.all([
    call('recovery/confirm', { token, newPassword: replacement }),
    call('recovery/confirm', { token, newPassword: replacement }),
  ]);
  assert.deepEqual(
    resetResults.map((r) => r.status).sort((a, b) => a - b),
    [200, 422],
  );
  for (const result of resetResults)
    await check(result, result.status, result.status === 422 ? 'LINK_UNAVAILABLE' : undefined);
  assert.equal(
    (await auth.handler(new Request(origin + '/api/auth/get-session', { headers: { cookie } })))
      .status,
    200,
  );
  assert.equal(
    await (
      await auth.handler(new Request(origin + '/api/auth/get-session', { headers: { cookie } }))
    ).json(),
    null,
  );
  const login = await post('sign-in/email', { email, password: replacement });
  assert.equal(login.status, 200);
  const currentCookie = login.headers
    .getSetCookie()
    .map((v) => v.split(';')[0])
    .join('; ');
  assert.equal((await login.json()).user.emailVerified, false);
  const verification = await bridge.issue(user, 'VERIFY_EMAIL', currentCookie);
  assert.ok(verification && Buffer.byteLength(verification) <= 4096);
  const scanner = await boundary(
    new Request(origin + '/api/auth/verification/confirm', { headers: { origin } }),
    '192.0.2.160',
  );
  assert.equal(scanner.status, 405);
  assert.equal(await gate.resolveCurrentUser('VERIFY_EMAIL', verification), user);
  await check(await call('verification/confirm', { token: verification }), 200);
  await check(await call('verification/confirm', { token: verification }), 422, 'LINK_UNAVAILABLE');
  await check(await call('verify-email', { token: verification }), 404, 'RESOURCE_UNAVAILABLE');
  for (let i = 0; i < 10; i++)
    await check(
      await call(
        'recovery/confirm',
        { token: 'invalid-synthetic-proof', newPassword: replacement },
        '192.0.2.161',
      ),
      422,
      'LINK_UNAVAILABLE',
    );
  const limited = await call(
    'verification/confirm',
    { token: 'invalid-synthetic-proof' },
    '192.0.2.161',
  );
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);
  await check(limited, 429, 'RATE_LIMIT');
  console.log(
    'Recovery HTTP: generic 202, token-only links, exact DTO, origin/bootstrap, cross-purpose denial, concurrent claim, session revocation, scanner denial and confirmation throttling passed',
  );
} finally {
  await requests.stopAndDrain(5000);
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
