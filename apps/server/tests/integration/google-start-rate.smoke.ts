import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import { createPool as createLockPool } from 'mysql2';
import { createPool } from 'mysql2/promise';
import { createApp } from '../../src/app/createApp.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';
import { identityFixturePoolOptions } from './identity-fixture-database.js';

assert.equal(process.env.NODE_ENV, 'production');
assert.equal(process.env.MUDRA_HOSTED_IDENTITY_FIXTURE, '1');
const options = identityFixturePoolOptions();
const database = createPool(options);
const locks = createLockPool(options);
const origin = 'https://mudra.example.invalid';
const identity = createIdentityComposition({
  database,
  locks,
  origin,
  secret: randomBytes(32).toString('hex'),
  gateKey: randomBytes(32),
  rateKey: randomBytes(32),
  csrfKey: randomBytes(32),
  google: {
    clientId: 'synthetic-rate.apps.googleusercontent.com',
    clientSecret: 'synthetic-only',
  },
  transport: async () => 'rejected',
});
const app = createApp(async () => {}, identity.router);
const server = app.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const start = () =>
    fetch('http://127.0.0.1:' + address.port + '/api/auth/google/start', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', 'x-mudra-csrf': 'bootstrap' },
      body: '{}',
    });

  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await start();
    assert.equal(response.status, 200);
    assert.equal(response.headers.getSetCookie().length, 1);
    await response.arrayBuffer();
  }
  const denied = await start();
  assert.equal(denied.status, 429);
  const retry = Number(denied.headers.get('retry-after'));
  assert.ok(Number.isSafeInteger(retry) && retry >= 1 && retry <= 86400);
  assert.equal(denied.headers.getSetCookie().length, 0);
  assert.equal(denied.headers.get('location'), null);
  assert.equal(denied.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await denied.json(), {
    error: {
      code: 'RATE_LIMIT',
      message: 'Authentication request could not be completed',
      requestId: denied.headers.get('x-request-id'),
    },
  });

  // The pinned library's provider-start window is ten seconds.
  await setTimeout(10_500);
  const recovered = await start();
  assert.equal(recovered.status, 200);
  assert.equal(recovered.headers.getSetCookie().length, 1);
  await recovered.arrayBuffer();
  console.log('Google production initiation throttle and recovery: PASS');
} finally {
  const drained = await identity.stopAndDrain(15000);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
  assert.equal(drained, true);
}
