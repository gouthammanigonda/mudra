import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { createRecoveryAdmission } from '../../src/domains/identity/recovery-admission.js';
import { createRecoveryRequest } from '../../src/domains/identity/recovery-request.js';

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
const admit = createRecoveryAdmission(createRateLimiter(database, randomBytes(32)));
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const email = 'capacity-known@example.invalid';
let release: () => void = () => {};
let entered: () => void = () => {};
const barrier = new Promise<void>((resolve) => {
  release = resolve;
});
const started = new Promise<void>((resolve) => {
  entered = resolve;
});
const service = createRecoveryRequest({
  database,
  admit,
  maxInFlight: 1,
  reservationMs: 400,
  bridge: {
    issue: async () => {
      entered();
      await barrier;
      return null;
    },
  },
  deliver: async () => 'unknown',
});
try {
  const signup = await auth.handler(
    new Request(origin + '/api/auth/sign-up/email', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email, name: 'Synthetic', password: 'Synthetic-only-passphrase-123' }),
    }),
  );
  assert.equal(signup.status, 200);
  // A nonexistent account still occupies the slot for the same reservation window.
  assert.deepEqual(await service.request('capacity-unknown@example.invalid', '192.0.2.120'), {
    kind: 'accepted',
  });
  await wait(50);
  assert.equal(service.pending(), 1);
  assert.deepEqual(await service.request('capacity-probe@example.invalid', '192.0.2.121'), {
    kind: 'unavailable',
  });
  await wait(400);
  assert.equal(service.pending(), 0);
  assert.deepEqual(await service.request(email, '192.0.2.122'), { kind: 'accepted' });
  await started;
  await wait(450);
  // Overrun is not cancelled or detached just because the reservation elapsed.
  assert.equal(service.pending(), 1);
  assert.equal(await service.stopAndDrain(20), false);
  assert.deepEqual(await service.request('capacity-probe@example.invalid', '192.0.2.123'), {
    kind: 'unavailable',
  });
  release();
  assert.equal(await service.stopAndDrain(1000), true);
  assert.equal(service.pending(), 0);

  // Interleave 12 known/unknown acknowledgement measurements using real admission/lookup.
  // Isolate address quotas per pair so measured paths do not silently become rate-limit paths.
  const knownTimes: number[] = [];
  const unknownTimes: number[] = [];
  for (let i = 0; i < 12; i++) {
    const pair = createRecoveryRequest({
      database,
      admit: createRecoveryAdmission(createRateLimiter(database, randomBytes(32))),
      maxInFlight: 2,
      reservationMs: 100,
      bridge: { issue: async () => null },
      deliver: async () => 'unknown',
    });
    const addresses =
      i % 2 === 0
        ? [email, 'capacity-unknown@example.invalid']
        : ['capacity-unknown@example.invalid', email];
    for (const address of addresses) {
      const before = performance.now();
      assert.deepEqual(await pair.request(address, '192.0.2.124'), { kind: 'accepted' });
      (address === email ? knownTimes : unknownTimes).push(performance.now() - before);
    }
    assert.equal(await pair.stopAndDrain(2000), true);
  }
  const stats = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    return {
      n: sorted.length,
      medianMs: Number(((sorted[5]! + sorted[6]!) / 2).toFixed(2)),
      maxMs: Number(sorted.at(-1)!.toFixed(2)),
    };
  };
  console.log(
    'Recovery capacity: equal minimum reservation, overrun retained, shutdown admission closed and drain timeout passed',
  );
  console.log(
    'Recovery timing sample (synthetic, not production proof): ' +
      JSON.stringify({ known: stats(knownTimes), unknown: stats(unknownTimes) }),
  );
} finally {
  release();
  await service.stopAndDrain(2000);
  await database.end();
}
