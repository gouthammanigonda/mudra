import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { chmod, copyFile, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:https';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createConfiguredServer } from '../../apps/server/dist/app/configured-server.js';
import { loadConfig } from '../../apps/server/dist/app/config.js';
import { createExpensiveOperationAdmission } from '../../apps/server/dist/infrastructure/resources/expensive-operation-admission.js';
import { createUploadFingerprinter } from '../../apps/server/dist/domains/documents/upload-idempotency.js';
import { databasePoolOptions } from '../../apps/server/dist/infrastructure/database/database.js';
import { createS3Storage } from '../../apps/server/dist/infrastructure/storage/s3-storage.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
const [bundle, binary, image, cert, key] = process.argv.slice(2);
assert.ok(bundle?.startsWith(process.env.RUNNER_TEMP + '/'));
assert.ok(binary?.startsWith('/probe/qpdf/'));
assert.match(image, /^node@sha256:[a-f0-9]{64}$/);
assert.ok(cert && key);
const docker = promisify(execFile);
const require = createRequire(new URL('../../apps/server/package.json', import.meta.url));
const { createPool } = require('mysql2');
const { Kysely, MysqlDialect } = require('kysely');
const pool = createPool(databasePoolOptions(config));
const db = pool.promise();
const runtimeDb = new Kysely({ dialect: new MysqlDialect({ pool }) });
const root = await mkdtemp(join(tmpdir(), 'mudra-upload-http-positive-'));
const independentAcquire = await createExpensiveOperationAdmission(root);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

// Independently generated, tiny classic-xref fixtures only.
function fixture(width, height) {
  const parts = ['%PDF-1.4\n'];
  const offsets = [0];
  for (const body of [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + width + ' ' + height + '] /Resources << >> >>',
  ]) {
    offsets.push(Buffer.byteLength(parts.join('')));
    parts.push((offsets.length - 1) + ' 0 obj\n' + body + '\nendobj\n');
  }
  const xref = Buffer.byteLength(parts.join(''));
  parts.push('xref\n0 4\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) parts.push(String(offset).padStart(10, '0') + ' 00000 n \n');
  parts.push('trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  const bytes = Buffer.from(parts.join(''));
  return { bytes, width, height, hash: sha(bytes) };
}
const fixtures = [fixture(300,400), fixture(500,600)];
let workerCalls = 0;
async function inspectPdf(directory, maxPages, signal) {
  const bytes = await readFile(join(directory, 'input.pdf'));
  const known = fixtures.find((f) => f.bytes.equals(bytes));
  if (!known || signal.aborted) return { kind: 'unavailable' };
  workerCalls++;
  // The API owns the single shared lease for the entire isolated worker call.
  assert.equal(await independentAcquire(new AbortController().signal), null);
  const mount = await mkdtemp(join(root, 'worker-'));
  const name = 'mudra-http-' + randomUUID();
  try {
    await chmod(mount, 0o755);
    await copyFile(join(directory, 'input.pdf'), join(mount, 'input.pdf'));
    await chmod(join(mount, 'input.pdf'), 0o444);
    const { stdout } = await docker('docker', [
      'run', '--name', name, '--network', 'none', '--read-only',
      '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
      '--user', '1000:1000', '--memory', '256m', '--memory-swap', '256m',
      '--cpus', '0.5', '--pids-limit', '32',
      '--tmpfs', '/tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777',
      '--mount', 'type=bind,src=' + bundle + ',dst=/probe,readonly',
      '--mount', 'type=bind,src=' + mount + ',dst=/fixture,readonly',
      image, 'node', '--max-old-space-size=64', '/probe/upload-synthetic-worker.mjs',
      binary, known.hash, String(maxPages),
    ], { signal, timeout: 45000, maxBuffer: 65536 });
    const records = stdout.split('\n').filter((line) => line.startsWith('MUDRA_INSPECTION_RESULT:'));
    assert.equal(records.length, 1);
    const result = JSON.parse(records[0].slice('MUDRA_INSPECTION_RESULT:'.length));
    const box = [0, 0, known.width, known.height];
    assert.deepEqual(result, {
      kind: 'inspection-verified', pageCount: 1,
      pages: [{ media: box, crop: box, rotation: 0, userUnit: 1 }],
    });
    return signal.aborted ? { kind: 'unavailable' } : result;
  } finally {
    // The lease is not released until the isolated child has stopped.
    await docker('docker', ['rm', '-f', name], { timeout: 10000, maxBuffer: 65536 });
    await rm(mount, { recursive: true, force: true });
  }
}

// Real AWS SDK requests through a synthetic TLS protocol peer; not a live
// cloud provider, not a mock Mudra endpoint. Only exact fixture bytes accepted.
const stored = new Map();
const events = [];
let peerError;
const peer = createServer({ cert: await readFile(cert), key: await readFile(key) }, async (req,res) => {
  try {
    const path = new URL(req.url, 'https://127.0.0.1').pathname;
    assert.match(path, /^\/probe-bucket\/v1\/original\/[a-f0-9-]{36}$/);
    assert.match(req.headers.authorization ?? '', /^AWS4-HMAC-SHA256 /);
    if (req.method === 'PUT') {
      assert.equal(req.headers['if-none-match'], '*');
      assert.equal(stored.has(path), false);
      const chunks = [];
      let total = 0;
      for await (const chunk of req) {
        total += chunk.length;
        assert.ok(total <= 4096);
        chunks.push(chunk);
      }
      const bytes = Buffer.concat(chunks);
      assert.equal(Number(req.headers['content-length']), bytes.length);
      assert.ok(fixtures.some((f) => f.bytes.equals(bytes)));
      stored.set(path, bytes);
      events.push('put');
      res.writeHead(200, { etag: '"fixture"' });
      res.end();
    } else {
      assert.equal(req.method, 'GET');
      assert.ok(stored.has(path));
      const bytes = stored.get(path);
      events.push('get');
      res.writeHead(200, { 'content-length': bytes.length, etag: '"fixture"' });
      res.end(bytes);
    }
  } catch (error) {
    peerError = error;
    res.writeHead(500);
    res.end();
  }
});
peer.listen(0, '127.0.0.1');
await once(peer, 'listening');
const storage = createS3Storage({
  endpoint: 'https://127.0.0.1:' + peer.address().port,
  region: 'auto', bucket: 'probe-bucket',
  accessKeyId: 'synthetic-access', secretAccessKey: 'synthetic-secret',
  maxBytes: 25000000, timeoutMs: 5000,
});
const origin = 'https://mudra.example.invalid';
const configured = await createConfiguredServer({
  origin, db: runtimeDb, database: db, locks: pool,
  secret: randomBytes(32).toString('hex'), gateKey: randomBytes(32),
  rateKey: randomBytes(32), csrfKey: randomBytes(32), peerMode: 'direct',
  transport: async () => 'accepted', configurationVersion: 2,
  controlledUpload: {
    multipartMaxBodyBytes: 25100000,
    service: {
      storage, fingerprinter: createUploadFingerprinter(randomBytes(32)),
      scratchRoot: root, timeoutMs: 60000, leaseMs: 120000, inspectPdf,
    },
  },
});
const server = configured.app.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/documents';
  const httpBase = 'http://127.0.0.1:' + server.address().port;
  const email = randomUUID() + '@upload.example.invalid';
  const signup = await fetch(httpBase + '/api/auth/sign-up/email', {
    method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-mudra-csrf': 'bootstrap' },
    body: JSON.stringify({ name: 'Synthetic PDF fixture', email, password: 'Synthetic-upload-password-123' }),
  });
  assert.equal(signup.status, 200);
  const cookie = signup.headers.getSetCookie().map((v) => v.split(';')[0]).join('; ');
  await db.execute('UPDATE `user` SET emailVerified=1 WHERE email=?', [email]);
  const session = await fetch(httpBase + '/api/auth/get-session', {
    headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
  });
  assert.equal(session.status, 200);
  const token = (await session.json()).data.csrfToken;
  assert.equal(typeof token, 'string');
  const advisory = await fetch(httpBase + '/api/v1/config/limits', { headers: { cookie } });
  assert.equal(advisory.status, 200);
  assert.equal((await advisory.json()).data.limits.maxPdfFilesPerRequest, 10);
  assert.equal((await fetch(httpBase + '/api/v1/health/ready')).status, 200);
  async function upload(path, fixture, operationKey, revision) {
    const body = new FormData();
    body.append('file', new Blob([fixture.bytes], { type: 'application/pdf' }), 'synthetic.pdf');
    if (revision !== undefined) body.append('expectedRevision', revision);
    const response = await fetch(base + path, {
      method: 'POST', headers: { origin, cookie, 'x-mudra-csrf': token, 'idempotency-key': operationKey }, body,
    });
    const payload = await response.json();
    assert.equal(response.status, 201, 'Upload returned ' + (payload.error?.code ?? response.status));
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    return payload.data;
  }
  const firstKey = randomUUID();
  const first = await upload('/uploads', fixtures[0], firstKey);
  assert.equal(first.revision, '1');
  assert.equal(first.file.position, 0);
  assert.equal(first.file.byteSize, fixtures[0].bytes.length);
  assert.equal(first.file.pages[0].mediaBox.width, '300.000000');
  assert.deepEqual(await upload('/uploads', fixtures[0], firstKey), first);
  const additionalKey = randomUUID();
  const path = '/' + first.documentId + '/uploads';
  const additional = await upload(path, fixtures[1], additionalKey, '1');
  assert.equal(additional.documentId, first.documentId);
  assert.equal(additional.revision, '2');
  assert.equal(additional.file.position, 1);
  assert.equal(additional.file.pages[0].mediaBox.width, '500.000000');
  assert.deepEqual(await upload(path, fixtures[1], additionalKey, '1'), additional);
  assert.equal(workerCalls, 2);
  assert.deepEqual(events, ['put','get','put','get']);
  assert.equal(stored.size, 2);
  const [rows] = await db.execute('SELECT COUNT(*) AS count FROM document_file WHERE document_id=?', [first.documentId]);
  assert.equal(Number(rows[0].count), 2);
  assert.deepEqual(await readdir(root), []);
  const next = await independentAcquire(new AbortController().signal);
  assert.ok(next);
  assert.equal(next(), true);
  assert.equal(await configured.stopAndDrain(15000), true);
  assert.ifError(peerError);
  console.log('UPLOAD_HTTP_SYNTHETIC_FIRST_ADDITIONAL_REPLAY_PASS');
  console.log('BFR_CONFIGURED_UPLOAD_SYNTHETIC_POSITIVE_PASS');
} finally {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  storage.close();
  peer.closeAllConnections();
  await new Promise((resolve) => peer.close(resolve));
  await runtimeDb.destroy();
  await rm(root, { recursive: true, force: true });
}
