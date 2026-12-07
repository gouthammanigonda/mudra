import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool as createLockPool } from 'mysql2';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createCoreHttpBoundary } from '../../src/domains/identity/core-http-boundary.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import { createIdentityTokenGate } from '../../src/domains/identity/token-gate.js';
import {
  createRecoveryDelivery,
  type RecoveryMail,
} from '../../src/domains/identity/recovery-delivery.js';
import { createCoreAdmission } from '../../src/domains/identity/core-admission.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { createRecoveryAdmission } from '../../src/domains/identity/recovery-admission.js';
import { createRecoveryRequest } from '../../src/domains/identity/recovery-request.js';
import { createRecoveryHttpBoundary } from '../../src/domains/identity/recovery-http-boundary.js';
import { createSignupVerification } from '../../src/domains/identity/signup-verification.js';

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
let transportFails = false;
const deliver = createRecoveryDelivery({
  origin,
  gate,
  transport: async (mail) => {
    if (transportFails) throw new Error('Synthetic transport failure');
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
const signupVerification = createSignupVerification({ origin, csrf, service });
const identity = createCoreHttpBoundary({
  auth,
  origin,
  csrf,
  signupVerification,
  admit: createCoreAdmission(limiter),
});
const recovery = createRecoveryHttpBoundary({
  origin,
  request: service,
  gate,
  bridge,
  limiter,
  verification: { csrf, service },
});
const email = 'signup-verification@example.invalid';
const password = 'Synthetic-only-passphrase-123';
const post = (path: string, body: object, cookie?: string) =>
  identity(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'x-mudra-csrf': 'bootstrap',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
    '192.0.2.180',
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
const resend = (cookie: string, proof: string) =>
  recovery(
    new Request(origin + '/api/auth/verification/request', {
      method: 'POST',
      headers: { origin, cookie, 'content-type': 'application/json', 'x-mudra-csrf': proof },
      body: '{}',
    }),
    '192.0.2.181',
  );
async function idle() {
  for (let i = 0; i < 300 && service.pending(); i++)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(service.pending(), 0);
}
const tokenFrom = (mail: RecoveryMail) =>
  new URLSearchParams(new URL(mail.text.split('\n\n')[1]!).hash.slice(1)).get('token');
try {
  const signup = await post('sign-up/email', { email, name: 'Synthetic', password });
  assert.equal(signup.status, 200);
  const cookie = cookieFrom(signup);
  const envelope = await signup.json();
  assert.deepEqual(Object.keys(envelope), ['data']);
  const payload = envelope.data;
  assert.deepEqual(Object.keys(payload), ['user']);
  assert.equal(payload.user.emailVerified, false);
  await idle();
  assert.equal(mails.length, 1);
  assert.equal(mails[0]!.to, email);
  const initial = tokenFrom(mails[0]!);
  assert.ok(initial);
  assert.equal(await gate.resolveCurrentUser('VERIFY_EMAIL', initial), payload.user.id);
  // Invalid or unrelated response identity/cookie must not trigger another delivery.
  await signupVerification(
    { ...payload.user, id: 'synthetic-mismatch' },
    signup.headers.getSetCookie(),
    '192.0.2.180',
  );
  await idle();
  assert.equal(mails.length, 1);
  const proof = await bootstrap(cookie);
  assert.ok(proof);
  assert.equal((await resend(cookie, proof)).status, 202);
  await idle();
  assert.equal(mails.length, 2);
  assert.equal(await gate.resolveCurrentUser('VERIFY_EMAIL', initial), null);
  assert.equal((await resend(cookie, proof)).status, 202);
  await idle();
  assert.equal(mails.length, 3);
  const limited = await resend(cookie, proof);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);
  const latest = tokenFrom(mails[2]!);
  assert.ok(latest);
  assert.equal(await bridge.verify(payload.user.id, latest), true);

  // A provider failure after signup must not undo registration or the new session.
  transportFails = true;
  const failedDelivery = await post('sign-up/email', {
    email: 'signup-mail-failure@example.invalid',
    name: 'Synthetic',
    password,
  });
  assert.equal(failedDelivery.status, 200);
  await idle();
  assert.equal(mails.length, 3);
  const session = await identity(
    new Request(origin + '/api/auth/get-session', {
      headers: { cookie: cookieFrom(failedDelivery), 'x-mudra-csrf': 'bootstrap' },
    }),
    '192.0.2.180',
  );
  assert.equal((await session.json()).data.user.email, 'signup-mail-failure@example.invalid');
  transportFails = false;
  const failureProof = await bootstrap(cookieFrom(failedDelivery));
  assert.ok(failureProof);
  assert.equal((await resend(cookieFrom(failedDelivery), failureProof)).status, 202);
  await idle();
  assert.equal(mails.length, 4);
  assert.equal(mails[3]!.to, 'signup-mail-failure@example.invalid');
  console.log(
    'Signup verification: bound initial delivery, token-free signup, shared resend quota, old-link denial and provider-failure recovery passed',
  );
} finally {
  await service.stopAndDrain(5000);
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
