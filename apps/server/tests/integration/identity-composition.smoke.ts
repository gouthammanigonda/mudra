import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createPool as createLockPool } from 'mysql2';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';
import type { RecoveryMail } from '../../src/domains/identity/recovery-delivery.js';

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
const gateKey = randomBytes(32);
const rateKey = randomBytes(32);
const csrfKey = randomBytes(32);
const mails: RecoveryMail[] = [];
let releaseTransport: () => void = () => {};
let enteredTransport: () => void = () => {};
const entered = new Promise<void>((resolve) => {
  enteredTransport = resolve;
});
const barrier = new Promise<void>((resolve) => {
  releaseTransport = resolve;
});
const dependencies = {
  database,
  locks,
  origin,
  secret: randomBytes(32).toString('hex'),
  gateKey,
  rateKey,
  csrfKey,
  reservationMs: 1500,
  transport: async (mail: RecoveryMail) => {
    mails.push(mail);
    enteredTransport();
    await barrier;
    return 'accepted' as const;
  },
};
assert.throws(() => createIdentityComposition({ ...dependencies, csrfKey: gateKey }));
const identity = createIdentityComposition(dependencies);
const app = createApp(async () => {}, identity.router);
const server = app.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const base = 'http://127.0.0.1:' + addr.port;
  const signup = await fetch(base + '/api/auth/sign-up/email', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'x-mudra-csrf': 'bootstrap' },
    body: JSON.stringify({
      email: 'composition-smoke@example.invalid',
      name: 'Synthetic',
      password: 'Synthetic-only-passphrase-123',
    }),
  });
  assert.equal(signup.status, 200);
  const cookie = signup.headers
    .getSetCookie()
    .map((v) => v.split(';')[0])
    .join('; ');
  assert.ok(cookie);
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      entered,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Synthetic delivery never entered')), 5000);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
  assert.equal(mails.length, 1);
  const proof = await identity.csrf.bootstrap(
    new Request(origin + '/api/auth/get-session', {
      headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
    }),
  );
  assert.ok(proof);
  const session = await fetch(base + '/api/auth/get-session', {
    headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
  });
  assert.equal(session.status, 200);
  assert.equal((await session.json()).data.user.email, 'composition-smoke@example.invalid');
  // Shutdown refuses fresh core and recovery requests and retains real unfinished work.
  assert.equal(await identity.stopAndDrain(20), false);
  const stopped = await fetch(base + '/api/auth/get-session', {
    headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
  });
  assert.equal(stopped.status, 503);
  const rejected = await fetch(base + '/api/auth/recovery/request', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'x-mudra-csrf': 'bootstrap' },
    body: JSON.stringify({ email: 'composition-smoke@example.invalid' }),
  });
  assert.equal(rejected.status, 503);
  releaseTransport();
  assert.equal(await identity.stopAndDrain(5000), true);
  assert.equal(await identity.stopAndDrain(100), true);
  assert.equal(mails.length, 1);
  console.log(
    'Identity composition: distinct keys, full service wiring, signup delivery, session bootstrap, shutdown admission and bounded drain passed',
  );
} finally {
  releaseTransport();
  await identity.stopAndDrain(5000);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
