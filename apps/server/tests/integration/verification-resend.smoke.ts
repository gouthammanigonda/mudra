import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import { createIdentityTokenGate } from '../../src/domains/identity/token-gate.js';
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
const gateKey = randomBytes(32);
const auth = createIdentity({ database, origin, secret });
const csrf = createAccountCsrf({ database, origin, auth, key: randomBytes(32) });
const bridge = createRecoveryBridge({ database, locks, origin, secret, gateKey });
const gate = createIdentityTokenGate(database, gateKey);
const limiter = createRateLimiter(database, randomBytes(32));
const mails: RecoveryMail[] = [];
const deliver = createRecoveryDelivery({
  origin,
  gate,
  transport: async (mail) => {
    mails.push(mail);
    return 'accepted';
  },
});
const service = createRecoveryRequest({
  database,
  admit: createRecoveryAdmission(limiter),
  bridge,
  deliver,
  csrf,
  reservationMs: 1500,
});
const boundary = createRecoveryHttpBoundary({
  origin,
  request: service,
  gate,
  bridge,
  limiter,
  verification: { csrf, service },
});
const password = 'Synthetic-only-passphrase-123';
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
const bootstrap = (cookie: string) =>
  csrf.bootstrap(
    new Request(origin + '/api/auth/get-session', {
      headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
    }),
  );
const resend = (
  cookie: string,
  proof: string,
  body: object = {},
  ip = '192.0.2.170',
  handler = boundary,
) =>
  handler(
    new Request(origin + '/api/auth/verification/request', {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'x-mudra-csrf': proof,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
    ip,
  );
async function idle() {
  for (let i = 0; i < 300 && service.pending(); i++)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(service.pending(), 0);
}
const tokenFrom = (mail: RecoveryMail) =>
  new URLSearchParams(new URL(mail.text.split('\n\n')[1]!).hash.slice(1)).get('token');
try {
  const email = 'verification-resend@example.invalid';
  const signup = await post('sign-up/email', { email, name: 'Synthetic', password });
  assert.equal(signup.status, 200);
  const user = (await signup.json()).user.id as string;
  const first = cookieFrom(signup);
  const secondLogin = await post('sign-in/email', { email, password });
  assert.equal(secondLogin.status, 200);
  const second = cookieFrom(secondLogin);
  const rawSession = async (cookie: string) => {
    const response = await auth.handler(
      new Request(origin + '/api/auth/get-session', { headers: { cookie } }),
    );
    return (await response.json()).session.id as string;
  };
  const firstId = await rawSession(first);
  const secondId = await rawSession(second);
  const clock = async (id: string) => {
    const [rows] = await database.execute<RowDataPacket[]>(
      'SELECT createdAt, updatedAt, expiresAt FROM session WHERE id=?',
      [id],
    );
    assert.equal(rows.length, 1);
    return rows[0]!;
  };
  await database.execute(
    'UPDATE session SET createdAt=CURRENT_TIMESTAMP(3)-INTERVAL 2 HOUR,updatedAt=CURRENT_TIMESTAMP(3)-INTERVAL 1 HOUR WHERE userId=?',
    [user],
  );
  const initialFirst = await clock(firstId);
  const initialSecond = await clock(secondId);
  const firstProof = await bootstrap(first);
  const secondProof = await bootstrap(second);
  assert.ok(firstProof && secondProof);
  assert.equal((await resend('', firstProof)).status, 401);
  assert.equal((await resend(second, firstProof)).status, 403);
  assert.equal((await resend(first, 'bootstrap')).status, 403);
  assert.equal((await resend(first, firstProof, { email: 'other@example.invalid' })).status, 400);
  assert.deepEqual(await clock(firstId), initialFirst);
  assert.deepEqual(await clock(secondId), initialSecond);
  const firstResponse = await resend(first, firstProof);
  assert.equal(firstResponse.status, 202);
  assert.deepEqual(await firstResponse.json(), { data: { accepted: true } });
  const touched = await clock(firstId);
  assert.ok(touched.updatedAt.getTime() > initialFirst.updatedAt.getTime());
  assert.deepEqual(touched.createdAt, initialFirst.createdAt);
  assert.deepEqual(touched.expiresAt, initialFirst.expiresAt);
  assert.deepEqual(await clock(secondId), initialSecond);
  await idle();
  assert.deepEqual(await clock(firstId), touched);
  assert.equal(mails.length, 1);
  assert.equal(mails[0]!.to, email);
  const old = tokenFrom(mails[0]!);
  assert.ok(old);
  // JWT timestamps are second-granular; idle reservation guarantees separate ticks.
  assert.equal((await resend(second, secondProof)).status, 202);
  await idle();
  assert.equal(mails.length, 2);
  const latest = tokenFrom(mails[1]!);
  assert.ok(latest && latest !== old);
  assert.equal(await gate.resolveCurrentUser('VERIFY_EMAIL', old), null);
  assert.equal(await gate.resolveCurrentUser('VERIFY_EMAIL', latest), user);
  assert.equal(await bridge.verify(user, latest), true);
  assert.equal((await resend(first, firstProof)).status, 202);
  await idle();
  assert.equal(mails.length, 2);
  const beforeLimit = await clock(secondId);
  assert.ok(beforeLimit.updatedAt.getTime() > initialSecond.updatedAt.getTime());
  const limited = await resend(second, secondProof, {}, '192.0.2.171');
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);
  assert.deepEqual(await clock(secondId), beforeLimit);
  await database.execute(
    'UPDATE session SET createdAt=CURRENT_TIMESTAMP(3)-INTERVAL 2 DAY,updatedAt=CURRENT_TIMESTAMP(3)-INTERVAL 24 HOUR WHERE id=?',
    [secondId],
  );
  const expired = await clock(secondId);
  assert.equal((await resend(second, secondProof)).status, 401);
  assert.deepEqual(await clock(secondId), expired);
  // A separate dispatcher with an isolated quota makes capacity denial deterministic.
  const capacityLimiter = createRateLimiter(database, randomBytes(32));
  const capacity = createRecoveryRequest({
    database,
    admit: createRecoveryAdmission(capacityLimiter),
    bridge,
    deliver,
    csrf,
    maxInFlight: 1,
    reservationMs: 3000,
  });
  const capacityBoundary = createRecoveryHttpBoundary({
    origin,
    request: capacity,
    gate,
    bridge,
    limiter: capacityLimiter,
    verification: { csrf, service: capacity },
  });
  const sendCapacity = () => resend(first, firstProof, {}, '192.0.2.172', capacityBoundary);
  try {
    assert.equal((await sendCapacity()).status, 202);
    const accepted = await clock(firstId);
    assert.equal(capacity.pending(), 1);
    assert.equal((await sendCapacity()).status, 503);
    assert.deepEqual(await clock(firstId), accepted);
    assert.equal(await capacity.stopAndDrain(5000), true);
    assert.equal((await sendCapacity()).status, 503);
    assert.deepEqual(await clock(firstId), accepted);
  } finally {
    await capacity.stopAndDrain(5000);
  }
  // Expiry can happen between passive authorization and durable admission.
  const raceLimiter = createRateLimiter(database, randomBytes(32));
  const raceAdmit = createRecoveryAdmission(raceLimiter);
  const race = createRecoveryRequest({
    database,
    admit: async (...args) => {
      const decision = await raceAdmit(...args);
      await database.execute(
        'UPDATE session SET createdAt=CURRENT_TIMESTAMP(3)-INTERVAL 2 DAY,updatedAt=CURRENT_TIMESTAMP(3)-INTERVAL 24 HOUR WHERE id=?',
        [firstId],
      );
      return decision;
    },
    bridge,
    deliver,
    csrf,
    reservationMs: 100,
  });
  const raceBoundary = createRecoveryHttpBoundary({
    origin,
    request: race,
    gate,
    bridge,
    limiter: raceLimiter,
    verification: { csrf, service: race },
  });
  try {
    assert.equal((await resend(first, firstProof, {}, '192.0.2.173', raceBoundary)).status, 503);
    const rejected = await clock(firstId);
    assert.ok(rejected.updatedAt.getTime() < Date.now() - 23 * 60 * 60 * 1000);
    assert.equal(await race.stopAndDrain(2000), true);
    assert.deepEqual(await clock(firstId), rejected);
    assert.equal(mails.length, 2);
  } finally {
    await race.stopAndDrain(5000);
  }
  assert.equal((await post('sign-out', {}, first)).status, 200);
  assert.equal((await resend(first, firstProof)).status, 401);
  assert.equal(await service.stopAndDrain(2000), true);
  console.log(
    'Verification resend: authenticated session/CSRF, caller recipient denial, token replacement, verified no-op, shared address quota and revoked denial passed',
  );
} finally {
  await service.stopAndDrain(5000);
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
