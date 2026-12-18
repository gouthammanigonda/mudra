import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPool } from 'mysql2';
import type { RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createUploadRouter } from '../../src/app/upload-router.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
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
const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
const csrf = createAccountCsrf({ database, auth, origin, key: randomBytes(32) });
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
const acquire = await createExpensiveOperationAdmission(root);
const workerAcquire = await createExpensiveOperationAdmission(root);
let inspectionCalls = 0;
const router = createUploadRouter({
  origin,
  csrf,
  peerMode: 'direct',
  multipartMaxBodyBytes: 25100000,
  service: {
    pool,
    storage,
    fingerprinter: createUploadFingerprinter(randomBytes(32)),
    scratchRoot: root,
    timeoutMs: 10000,
    leaseMs: 60000,
    async inspectPdf() {
      inspectionCalls++;
      throw new Error('Unexpected worker invocation in negative HTTP fixture');
    },
  },
  acquireAdmission: (_userId, _peer, signal) => acquire(signal),
});
const server = createApp(async () => {}, undefined, undefined, undefined, router).listen(
  0,
  '127.0.0.1',
);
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
  const signup = await auth.handler(
    new Request(origin + '/api/auth/sign-up/email', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Synthetic upload',
        email,
        password: 'Synthetic-upload-password-123',
      }),
    }),
  );
  assert.equal(signup.status, 200);
  const cookie = cookieFrom(signup);
  const token = await csrf.bootstrap(
    new Request(origin + '/api/auth/get-session', {
      headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
    }),
  );
  assert.ok(token);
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
} finally {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  storage.close();
  await database.end();
  await rm(root, { recursive: true, force: true });
}
