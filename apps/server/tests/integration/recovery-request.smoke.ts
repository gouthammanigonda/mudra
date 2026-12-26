import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool as createLockPool } from 'mysql2';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { createRecoveryAdmission } from '../../src/domains/identity/recovery-admission.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import { createRecoveryDelivery } from '../../src/domains/identity/recovery-delivery.js';
import { createIdentityTokenGate } from '../../src/domains/identity/token-gate.js';
import { createRecoveryRequest } from '../../src/domains/identity/recovery-request.js';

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
const rateLimitDatabase = createPool({ ...options, connectionLimit: 1 });
const locks = createLockPool({ ...options, connectionLimit: 4 });
const origin = 'https://mudra.example.invalid';
const secret = randomBytes(32).toString('hex');
const gateKey = randomBytes(32);
const auth = createIdentity({ database, origin, secret });
const bridge = createRecoveryBridge({ database, locks, origin, secret, gateKey });
const gate = createIdentityTokenGate(database, gateKey);
const admit = createRecoveryAdmission(createRateLimiter(rateLimitDatabase, randomBytes(32)));
const email = 'generic-recovery@example.invalid';
const unknown = 'unknown-generic-recovery@example.invalid';
const password = 'Synthetic-only-passphrase-123';
let releaseTransport: () => void = () => {};
let enteredTransport: () => void = () => {};
const entered = new Promise<void>((resolve) => {
  enteredTransport = resolve;
});
const barrier = new Promise<void>((resolve) => {
  releaseTransport = resolve;
});
let attempts = 0;
const deliver = createRecoveryDelivery({
  origin,
  gate,
  transport: async () => {
    attempts++;
    enteredTransport();
    await barrier;
    return 'accepted';
  },
});
const request = createRecoveryRequest({
  database,
  admit,
  bridge,
  deliver,
  maxInFlight: 2,
  reservationMs: 1500,
});
async function idle() {
  for (let i = 0; i < 300 && request.pending(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(request.pending(), 0);
}
try {
  // Keep quota checks in one window without changing the clock used by recovery tokens.
  await rateLimitDatabase.query('SET SESSION timestamp = ?', [
    Date.UTC(2026, 0, 1, 12, 30) / 1_000,
  ]);
  const signup = await auth.handler(
    new Request(origin + '/api/auth/sign-up/email', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email, name: 'Synthetic', password }),
    }),
  );
  assert.equal(signup.status, 200);
  const knownStart = performance.now();
  const known = await request.request(email.toUpperCase(), '192.0.2.101');
  const knownMs = performance.now() - knownStart;
  assert.deepEqual(known, { kind: 'accepted' });
  await entered;
  // Provider is deliberately still waiting. Unknown acknowledgement must be identical.
  const unknownStart = performance.now();
  const missing = await request.request(unknown, '192.0.2.102');
  const unknownMs = performance.now() - unknownStart;
  assert.deepEqual(missing, known);
  assert.equal(attempts, 1);
  assert.equal(request.pending(), 2);
  const overloaded = await request.request('third-generic-recovery@example.invalid', '192.0.2.103');
  assert.deepEqual(overloaded, { kind: 'unavailable' });
  releaseTransport();
  await idle();
  assert.equal(attempts, 1);
  assert.deepEqual(await request.request('not-an-email', '192.0.2.101'), { kind: 'invalid' });

  const full = createRecoveryRequest({
    database,
    admit,
    bridge,
    maxInFlight: 1,
    reservationMs: 1500,
    deliver: async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return 'unknown';
    },
  });
  assert.deepEqual(await full.request(email, '192.0.2.104'), { kind: 'accepted' });
  assert.deepEqual(await full.request(unknown, '192.0.2.105'), { kind: 'unavailable' });
  for (let i = 0; i < 300 && full.pending(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(full.pending(), 0);
  assert.equal(await full.stopAndDrain(20), true);
  assert.deepEqual(await full.request(unknown, '192.0.2.110'), { kind: 'unavailable' });
  const limited = await request.request(email, '192.0.2.106');
  // Two accepted requests so far; third remains allowed.
  assert.deepEqual(limited, { kind: 'accepted' });
  const denied = await request.request(email.toUpperCase(), '192.0.2.107');
  assert.equal(denied.kind, 'limited');
  await idle();
  console.log(
    'Recovery request: identical generic acknowledgements, deferred provider work, bounded capacity and normalized throttling passed',
  );
  console.log(
    'Recovery acknowledgement timing (single synthetic pair, not statistical proof): ' +
      JSON.stringify({ knownMs: Math.round(knownMs), unknownMs: Math.round(unknownMs) }),
  );
} finally {
  releaseTransport();
  await idle();
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await rateLimitDatabase.end();
  await database.end();
}
