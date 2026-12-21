import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { Kysely, MysqlDialect } from 'kysely';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPool } from 'mysql2';
import type { RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createConfiguredServer } from '../../src/app/configured-server.js';
import { createUploadFingerprinter } from '../../src/domains/documents/upload-idempotency.js';
import { databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { createExpensiveOperationAdmission } from '../../src/infrastructure/resources/expensive-operation-admission.js';
import { createS3Storage } from '../../src/infrastructure/storage/s3-storage.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
const pool = createPool(databasePoolOptions(config));
const database = pool.promise();
const origin = 'https://mudra.example.invalid';
const db = new Kysely<Record<string, never>>({ dialect: new MysqlDialect({ pool }) });
const root = await mkdtemp(join(tmpdir(), 'mudra-upload-http-'));
// This is negative HTTP acceptance only: no provider or parser may be reached.
// The real adapter is configured with a loopback-only unavailable endpoint.
const storage = createS3Storage({
  endpoint: 'https://127.0.0.1:1',
  region: 'auto',
  bucket: 'synthetic',
  accessKeyId: 'synthetic-access',
  secretAccessKey: 'synthetic-secret',
  maxBytes: 25000000,
  timeoutMs: 1000,
});
const workerAcquire = await createExpensiveOperationAdmission(root);
// Keep the existing production-duration identity reservation; finish it before
// asserting the independent upload shutdown budget.
const signupReservationMs = 12000;
let inspectionCalls = 0;
const serverOptions = {
  origin,
  db,
  database,
  locks: pool,
  secret: randomBytes(32).toString('hex'),
  gateKey: randomBytes(32),
  rateKey: randomBytes(32),
  csrfKey: randomBytes(32),
  peerMode: 'direct' as const,
  transport: async () => 'accepted' as const,
  reservationMs: signupReservationMs,
  controlledUpload: {
    multipartMaxBodyBytes: 25100000,
    service: {
      storage,
      fingerprinter: createUploadFingerprinter(randomBytes(32)),
      scratchRoot: root,
      timeoutMs: 10000,
      leaseMs: 60000,
      async inspectPdf(): Promise<never> {
        inspectionCalls++;
        throw new Error('Unexpected worker invocation in negative HTTP fixture');
      },
    },
  },
};
await assert.rejects(createConfiguredServer(serverOptions), /require configuration v2/);
// The other disposable combined database has the same installed schema, but
// cannot substitute for the configured upload authority.
const alternatePool = createPool(
  databasePoolOptions({ ...config, DB_NAME: 'mudra_combined_config_test' }),
);
try {
  await assert.rejects(
    createConfiguredServer({
      ...serverOptions,
      configurationVersion: 2,
      locks: alternatePool,
    }),
    /Controlled upload database mismatch/,
  );
  await assert.rejects(
    createConfiguredServer({
      ...serverOptions,
      configurationVersion: 2,
      database: alternatePool.promise(),
    }),
    /Controlled upload database mismatch/,
  );
  console.info('BFR_CONTROLLED_UPLOAD_DATABASE_MISMATCH_PASS');
} finally {
  await alternatePool.promise().end();
}
const configured = await createConfiguredServer({ ...serverOptions, configurationVersion: 2 });
const server = configured.app.listen(0, '127.0.0.1');
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');

try {
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = 'http://127.0.0.1:' + address.port + '/api/v1/documents';
  const path = base + '/uploads';
  const email = randomUUID() + '@upload.example.invalid';
  const httpBase = 'http://127.0.0.1:' + address.port;
  const signup = await fetch(httpBase + '/api/auth/sign-up/email', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'x-mudra-csrf': 'bootstrap' },
    body: JSON.stringify({
      name: 'Synthetic upload',
      email,
      password: 'Synthetic-upload-password-123',
    }),
  });
  assert.equal(signup.status, 200);
  const signupCompletedAt = performance.now();
  const cookie = cookieFrom(signup);
  const session = await fetch(httpBase + '/api/auth/get-session', {
    headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
  });
  assert.equal(session.status, 200);
  const token = (await session.json()).data.csrfToken;
  assert.equal(typeof token, 'string');
  const [users] = await database.execute<RowDataPacket[]>('SELECT id FROM `user` WHERE email = ?', [
    email,
  ]);
  const userId = users[0]?.id;
  assert.equal(typeof userId, 'string');
  const form = (revision?: string) => {
    const body = new FormData();
    body.append('file', new Blob(['not-a-pdf'], { type: 'application/pdf' }), 'synthetic.pdf');
    if (revision !== undefined) body.append('expectedRevision', revision);
    return body;
  };
  const headers = { cookie, origin, 'x-mudra-csrf': token, 'idempotency-key': randomUUID() };
  const post = (url: string, body: FormData, overrides: Record<string, string> = {}) =>
    fetch(url, { method: 'POST', headers: { ...headers, ...overrides }, body });
  async function denied(response: Response, status: number, code: string) {
    assert.equal(response.status, status);
    const body = await response.json();
    assert.deepEqual(Object.keys(body), ['error']);
    assert.equal(body.error.code, code);
    assert.equal(body.error.requestId, response.headers.get('x-request-id'));
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.getSetCookie().length, 0);
  }
  await denied(await post(path, form(), { cookie: '' }), 401, 'AUTHENTICATION_REQUIRED');
  await denied(
    await post(path, form(), { origin: 'https://other.example.invalid' }),
    403,
    'INVALID_ORIGIN',
  );
  await denied(await post(path, form(), { 'x-mudra-csrf': 'invalid' }), 403, 'CSRF_INVALID');
  await denied(await post(path, form()), 403, 'FORBIDDEN');
  await database.execute('UPDATE `user` SET emailVerified=1 WHERE id=?', [userId]);
  const advisory = await fetch(httpBase + '/api/v1/config/limits', { headers: { cookie } });
  assert.equal(advisory.status, 200);
  assert.equal((await advisory.json()).data.limits.maxPdfFilesPerRequest, 10);
  assert.equal((await fetch(httpBase + '/api/v1/health/ready')).status, 200);
  const workerLease = await workerAcquire(new AbortController().signal);
  assert.ok(workerLease);
  await denied(await post(path, form()), 503, 'TEMPORARY_UNAVAILABLE');
  assert.equal(await workerLease(), true);
  await denied(await post(path, form('1')), 400, 'INVALID_REQUEST');
  await denied(await post(base + '/' + randomUUID() + '/uploads', form()), 400, 'INVALID_REQUEST');
  await denied(
    await post(base + '/' + randomUUID() + '/uploads', form('1')),
    404,
    'RESOURCE_UNAVAILABLE',
  );
  await denied(await post(path, form()), 422, 'INVALID_PDF');
  const [documents] = await database.execute<RowDataPacket[]>(
    'SELECT id FROM document WHERE owner_id=?',
    [userId],
  );
  assert.equal(documents.length, 0);
  const [reservations] = await database.execute<RowDataPacket[]>(
    'SELECT id FROM upload_reservation WHERE owner_id=? AND expires_at > UTC_TIMESTAMP(3)',
    [userId],
  );
  assert.equal(reservations.length, 0);
  assert.equal(inspectionCalls, 0);
  assert.deepEqual(await readdir(root), []);
  console.info('UPLOAD_HTTP_NEGATIVE_ACCEPTANCE_PASS');
  console.info('UPLOAD_SHARED_RESOURCE_ADMISSION_PASS');

  // Signup schedules a privacy-preserving minimum-duration identity slot before
  // responding. Do not confuse that unrelated slot with an upload drain failure.
  await delay(Math.max(0, signupCompletedAt + signupReservationMs - performance.now()));
  // A request with an unfinished multipart body holds the shared scratch lease.
  const unfinished = httpRequest(path, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'multipart/form-data; boundary=synthetic' },
  });
  unfinished.on('error', () => {});
  try {
    unfinished.write(
      '--synthetic\r\nContent-Disposition: form-data; name="file"; filename="synthetic.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-',
    );
    // Observe actual multipart scratch, not just the admission marker.
    let spooled = false;
    for (let i = 0; i < 100; i++) {
      const directory = (await readdir(root)).find((entry) => entry.startsWith('mudra-multipart-'));
      if (directory && (await readdir(join(root, directory))).includes('payload.pdf')) {
        spooled = true;
        break;
      }
      await delay(20);
    }
    assert.ok((await readdir(root)).includes('.expensive-operation-held'));
    assert.ok(spooled);
    assert.equal(await configured.stopAndDrain(0), false);
    await denied(await post(path, form()), 503, 'TEMPORARY_UNAVAILABLE');
  } finally {
    unfinished.destroy();
  }
  // Check the aborted upload releases its scratch independently, before the
  // whole-server drain assertion. Preserve the original ten-second budget.
  const drained = configured.stopAndDrain(10000);
  for (let i = 0; i < 100 && (await readdir(root)).length !== 0; i++) await delay(20);
  assert.deepEqual(await readdir(root), []);
  assert.equal(await drained, true);
  const nextLease = await workerAcquire(new AbortController().signal);
  assert.ok(nextLease);
  assert.equal(await nextLease(), true);
  // With the listener still open and scratch admission free, a drained API
  // must not accept work or advertise readiness from a cached snapshot.
  assert.equal((await fetch(httpBase + '/api/v1/health/live')).status, 200);
  const readiness = await fetch(httpBase + '/api/v1/health/ready');
  assert.equal(readiness.status, 503);
  assert.equal((await readiness.json()).error.code, 'TEMPORARY_UNAVAILABLE');
  await denied(
    await fetch(httpBase + '/api/v1/config/limits', { headers: { cookie } }),
    503,
    'TEMPORARY_UNAVAILABLE',
  );
  await denied(
    await fetch(httpBase + '/api/auth/get-session', {
      headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
    }),
    503,
    'TEMPORARY_UNAVAILABLE',
  );
  await denied(await post(path, form()), 503, 'TEMPORARY_UNAVAILABLE');
  assert.deepEqual(await readdir(root), []);
  assert.equal(inspectionCalls, 0);
  assert.equal(await configured.stopAndDrain(10000), true);
  console.info('BFR_CONTROLLED_POST_DRAIN_BOUNDARIES_PASS');
  console.info('BFR_CONTROLLED_UPLOAD_COMPOSITION_DRAIN_PASS');
} finally {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  storage.close();
  await db.destroy();
  await rm(root, { recursive: true, force: true });
}
