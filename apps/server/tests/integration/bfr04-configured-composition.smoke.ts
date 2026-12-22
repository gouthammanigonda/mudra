import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Kysely, MysqlDialect } from 'kysely';
import { createPool } from 'mysql2';
import type { RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { stopConfiguredProcess } from '../../src/app/configured-process.js';
import { createConfiguredServer } from '../../src/app/configured-server.js';
import { createUploadFingerprinter } from '../../src/domains/documents/upload-idempotency.js';
import { databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { createExpensiveOperationAdmission } from '../../src/infrastructure/resources/expensive-operation-admission.js';
import { createS3Storage } from '../../src/infrastructure/storage/s3-storage.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_bfr02_e2e_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
const certPath = process.env.BFR02_TLS_CERT;
const keyPath = process.env.BFR02_TLS_KEY;
assert.ok(certPath && keyPath);

function pdfFixture(width: number, height: number) {
  const parts = ['%PDF-1.4\n'];
  const offsets = [0];
  for (const body of [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << >> >>`,
  ]) {
    offsets.push(Buffer.byteLength(parts.join('')));
    parts.push(`${offsets.length - 1} 0 obj\n${body}\nendobj\n`);
  }
  const xref = Buffer.byteLength(parts.join(''));
  parts.push('xref\n0 4\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) {
    parts.push(`${String(offset).padStart(10, '0')} 00000 n \n`);
  }
  parts.push(`trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return { bytes: Buffer.from(parts.join('')), width, height };
}

const fixtures = [pdfFixture(300, 400), pdfFixture(500, 600)];
const pool = createPool(databasePoolOptions(config));
const database = pool.promise();
const runtimeDb = new Kysely<Record<string, never>>({ dialect: new MysqlDialect({ pool }) });
const root = await mkdtemp(join(tmpdir(), 'mudra-bfr04-composition-'));
const independentAcquire = await createExpensiveOperationAdmission(root);
const stored = new Map<string, Buffer>();
const events: string[] = [];
let peerError: unknown;
let workerCalls = 0;

const peer = createServer(
  { cert: await readFile(certPath), key: await readFile(keyPath) },
  async (req, res) => {
    try {
      const path = new URL(req.url ?? '/', 'https://127.0.0.1').pathname;
      assert.match(path, /^\/bfr04-bucket\/v1\/original\/[a-f0-9-]{36}$/);
      assert.match(req.headers.authorization ?? '', /^AWS4-HMAC-SHA256 /);
      if (req.method === 'PUT') {
        assert.equal(req.headers['if-none-match'], '*');
        assert.equal(stored.has(path), false);
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const bytes = Buffer.concat(chunks);
        assert.equal(Number(req.headers['content-length']), bytes.length);
        stored.set(path, bytes);
        events.push('put');
        res.writeHead(200, { etag: '"bfr04"' });
        res.end();
        return;
      }
      if (req.method === 'GET') {
        const bytes = stored.get(path);
        assert.ok(bytes);
        events.push('get');
        res.writeHead(200, { 'content-length': String(bytes.length), etag: '"bfr04"' });
        res.end(bytes);
        return;
      }
      throw new Error(`Unexpected ${req.method} ${path}`);
    } catch (error) {
      peerError = error;
      res.writeHead(500);
      res.end();
    }
  },
);
await new Promise<void>((resolve) => peer.listen(0, '127.0.0.1', resolve));
const peerAddress = peer.address();
assert.ok(peerAddress && typeof peerAddress !== 'string');

const storage = createS3Storage({
  endpoint: `https://127.0.0.1:${peerAddress.port}`,
  region: 'auto',
  bucket: 'bfr04-bucket',
  accessKeyId: 'synthetic-access',
  secretAccessKey: 'synthetic-secret',
  maxBytes: 25_000_000,
  timeoutMs: 5_000,
});
const origin = 'https://mudra.example.invalid';
const ownerId = randomUUID();
const email = `${randomUUID()}@bfr04.example.invalid`;
const configured = await createConfiguredServer({
  origin,
  ownerId,
  db: runtimeDb,
  database,
  locks: pool,
  secret: randomBytes(32).toString('hex'),
  gateKey: randomBytes(32),
  rateKey: randomBytes(32),
  csrfKey: randomBytes(32),
  peerMode: 'direct',
  transport: async () => 'accepted',
  configurationVersion: 2,
  controlledUpload: {
    multipartMaxBodyBytes: 25_100_000,
    service: {
      storage,
      fingerprinter: createUploadFingerprinter(randomBytes(32)),
      scratchRoot: root,
      timeoutMs: 15_000,
      leaseMs: 60_000,
      async inspectPdf(directory, _maxPages, signal) {
        const bytes = await readFile(join(directory, 'input.pdf'));
        const known = fixtures.find((item) => item.bytes.equals(bytes));
        if (!known || signal.aborted) return { kind: 'unavailable' as const };
        workerCalls += 1;
        assert.equal(await independentAcquire(new AbortController().signal), null);
        const box = [0, 0, known.width, known.height] as [number, number, number, number];
        return {
          kind: 'inspection-verified' as const,
          pageCount: 1,
          pages: [{ media: box, crop: box, rotation: 0 as const, userUnit: 1 }],
        };
      },
    },
  },
});
const server = configured.app.listen(0, '127.0.0.1');
await once(server, 'listening');
const addr = server.address();
assert.ok(addr && typeof addr !== 'string');
const httpBase = `http://127.0.0.1:${addr.port}`;
const docsBase = `${httpBase}/api/v1/documents`;

function assertSafeHeaders(response: Response, cacheControl: string) {
  assert.equal(response.headers.get('cache-control'), cacheControl);
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(response.headers.get('x-request-id'));
}

try {
  // 1. Common safe envelope across live, ready and unknown routes.
  const live = await fetch(`${httpBase}/api/v1/health/live`);
  assert.equal(live.status, 200);
  assertSafeHeaders(live, 'no-store');
  const ready = await fetch(`${httpBase}/api/v1/health/ready`);
  assert.equal(ready.status, 200);
  assertSafeHeaders(ready, 'no-store');
  const missing = await fetch(`${httpBase}/api/v1/unknown`);
  assert.equal(missing.status, 404);
  assertSafeHeaders(missing, 'no-store');
  console.info('BFR04_COMMON_SAFE_ENVELOPE_PASS');

  // 2. Real session signup/verification + v2 config advisory & admin boundary.
  const signup = await fetch(`${httpBase}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'x-mudra-csrf': 'bootstrap' },
    body: JSON.stringify({
      name: 'Synthetic BFR04',
      email,
      password: 'Synthetic-bfr04-password-123',
    }),
  });
  assert.equal(signup.status, 200);
  const cookie = signup.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  await database.execute('UPDATE `user` SET emailVerified = 1 WHERE email = ?', [email]);
  const [users] = await database.execute<RowDataPacket[]>('SELECT id FROM `user` WHERE email = ?', [
    email,
  ]);
  const userId = users[0]?.id as string;
  assert.ok(userId);
  assert.notEqual(userId, ownerId);

  const sessionRes = await fetch(`${httpBase}/api/auth/get-session`, {
    headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
  });
  assert.equal(sessionRes.status, 200);
  const csrfToken = (await sessionRes.json()).data.csrfToken as string;
  assert.ok(csrfToken);

  const limitsRes = await fetch(`${httpBase}/api/v1/config/limits`, { headers: { cookie } });
  assert.equal(limitsRes.status, 200);
  assertSafeHeaders(limitsRes, 'private, no-store');
  const limitsBody = await limitsRes.json();
  assert.deepEqual(Object.keys(limitsBody.data.limits).sort(), [
    'maxPdfBytesPerRequest',
    'maxPdfFilesPerRequest',
    'maxPdfPagesPerRequest',
    'maxRecipientsPerRequest',
    'maxUploadedMarkBytes',
  ]);
  // Non-owner receives uniform 404 to conceal admin config history.
  const adminDenied = await fetch(`${httpBase}/api/v1/admin/config/history`, {
    headers: { cookie },
  });
  assert.equal(adminDenied.status, 404);
  assertSafeHeaders(adminDenied, 'private, no-store');
  assert.equal((await adminDenied.json()).error.code, 'RESOURCE_UNAVAILABLE');
  console.info('BFR04_CONFIG_AND_ADMIN_BOUNDARY_PASS');

  // 3. Positive first upload, replay, additional upload, and replay over real MySQL + S3-TLS.
  async function upload(
    path: string,
    bytes: Buffer,
    key: string,
    options: { revision?: string; allowDuplicate?: boolean } = {},
  ) {
    const body = new FormData();
    body.append('file', new Blob([bytes], { type: 'application/pdf' }), 'contract.pdf');
    if (options.revision !== undefined) body.append('expectedRevision', options.revision);
    if (options.allowDuplicate !== undefined) {
      body.append('allowDuplicate', String(options.allowDuplicate));
    }
    return fetch(`${docsBase}${path}`, {
      method: 'POST',
      headers: { origin, cookie, 'x-mudra-csrf': csrfToken, 'idempotency-key': key },
      body,
    });
  }

  const firstKey = randomUUID();
  const firstRes = await upload('/uploads', fixtures[0]!.bytes, firstKey);
  assert.equal(firstRes.status, 201);
  assertSafeHeaders(firstRes, 'private, no-store');
  const firstData = (await firstRes.json()).data;
  assert.equal(firstData.revision, '1');
  assert.equal(firstData.file.position, 0);
  assert.equal(firstData.file.pages[0].mediaBox.width, '300.000000');

  const firstReplay = await upload('/uploads', fixtures[0]!.bytes, firstKey);
  assert.equal(firstReplay.status, 201);
  assert.deepEqual((await firstReplay.json()).data, firstData);

  const additionalKey = randomUUID();
  const addPath = `/${firstData.documentId}/uploads`;
  const addRes = await upload(addPath, fixtures[1]!.bytes, additionalKey, { revision: '1' });
  assert.equal(addRes.status, 201);
  assertSafeHeaders(addRes, 'private, no-store');
  const addData = (await addRes.json()).data;
  assert.equal(addData.revision, '2');
  assert.equal(addData.file.position, 1);
  assert.equal(addData.file.pages[0].mediaBox.width, '500.000000');

  const addReplay = await upload(addPath, fixtures[1]!.bytes, additionalKey, { revision: '1' });
  assert.equal(addReplay.status, 201);
  assert.deepEqual((await addReplay.json()).data, addData);
  assert.equal(workerCalls, 2);
  assert.deepEqual(events, ['put', 'get', 'put', 'get']);
  assert.equal(stored.size, 2);
  console.info('BFR04_CONTROLLED_UPLOAD_POSITIVE_REPLAY_PASS');

  // 4. Duplicate confirmation, revision conflict, idempotency conflict, and 413 body budget.
  const dupRes = await upload(addPath, fixtures[0]!.bytes, randomUUID(), {
    revision: '2',
    allowDuplicate: false,
  });
  assert.equal(dupRes.status, 409);
  assertSafeHeaders(dupRes, 'private, no-store');
  assert.equal((await dupRes.json()).error.code, 'INVALID_STATE');

  const revConflict = await upload(addPath, fixtures[0]!.bytes, randomUUID(), {
    revision: '1',
    allowDuplicate: true,
  });
  assert.equal(revConflict.status, 409);
  assertSafeHeaders(revConflict, 'private, no-store');
  const revBody = await revConflict.json();
  assert.equal(revBody.error.code, 'REVISION_CONFLICT');
  assert.equal(revBody.error.currentRevision, '2');

  const idemConflict = await upload('/uploads', fixtures[1]!.bytes, firstKey);
  assert.equal(idemConflict.status, 409);
  assertSafeHeaders(idemConflict, 'private, no-store');
  assert.equal((await idemConflict.json()).error.code, 'IDEMPOTENCY_CONFLICT');

  const oversized = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(25_100_100, 0x20)]);
  const tooLarge = await upload('/uploads', oversized, randomUUID());
  assert.equal(tooLarge.status, 413);
  assertSafeHeaders(tooLarge, 'private, no-store');
  assert.equal((await tooLarge.json()).error.code, 'UPLOAD_TOO_LARGE');

  // Shared slot busy returns 503; scratch root remains empty afterwards.
  const lease = await independentAcquire(new AbortController().signal);
  assert.ok(lease);
  const busy = await upload('/uploads', fixtures[0]!.bytes, randomUUID());
  assert.equal(busy.status, 503);
  assertSafeHeaders(busy, 'private, no-store');
  assert.equal((await busy.json()).error.code, 'TEMPORARY_UNAVAILABLE');
  assert.equal(lease(), true);
  assert.deepEqual(await readdir(root), []);
  assert.ifError(peerError);
  console.info('BFR04_CONTROLLED_CONFLICT_AND_BUDGET_PASS');

  // 5. Full process shutdown closes listener first, drains cleanly, and closes pools once.
  let poolClosed = 0;
  const stopped = await stopConfiguredProcess(
    {
      server,
      stopAndDrain: configured.stopAndDrain,
      async closePools() {
        poolClosed += 1;
        await runtimeDb.destroy();
      },
    },
    15_000,
  );
  assert.equal(stopped, true);
  assert.equal(server.listening, false);
  assert.equal(poolClosed, 1);
  console.info('BFR04_CONTROLLED_PROCESS_SHUTDOWN_PASS');
} finally {
  if (server.listening) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  storage.close();
  peer.closeAllConnections();
  await new Promise<void>((resolve) => peer.close(() => resolve()));
  await runtimeDb.destroy().catch(() => {});
  await rm(root, { recursive: true, force: true });
}
