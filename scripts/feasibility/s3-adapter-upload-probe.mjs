import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:https';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { createS3Storage } from '../../apps/server/dist/infrastructure/storage/s3-storage.js';
import { stageAndInspectUpload } from '../../apps/server/dist/infrastructure/pdf/upload-staging.js';
import { newObjectIdentity } from '../../apps/server/dist/domains/documents/private-object.js';

const [certPath, keyPath] = process.argv.slice(2);
assert.ok(certPath && keyPath);
const bytes = Buffer.from('%PDF-1.7\nsynthetic transport only\n%%EOF\n');
const sha256 = createHash('sha256').update(bytes).digest('hex');
const expected = { byteLength: bytes.length, sha256 };
const stored = new Map();
const events = [];
let fixtureFailure;
let corruptRead = false;

// Synthetic TLS protocol peer, not a real provider or a mock Mudra API.
const server = createServer({
  cert: await readFile(certPath),
  key: await readFile(keyPath),
}, async (req, res) => {
  try {
    const url = new URL(req.url, 'https://127.0.0.1');
    assert.match(url.pathname, /^\/probe-bucket\/v1\/original\/[a-f0-9-]{36}$/);
    assert.match(req.headers.authorization ?? '', /^AWS4-HMAC-SHA256 /);
    if (req.method === 'PUT') {
      events.push('put');
      assert.equal(req.headers['if-none-match'], '*');
      assert.equal(Number(req.headers['content-length']), bytes.length);
      assert.equal(req.headers['x-amz-trailer'], undefined);
      let count = 0;
      const chunks = [];
      for await (const chunk of req) {
        count += chunk.length;
        assert.ok(count <= bytes.length);
        chunks.push(chunk);
      }
      const incoming = Buffer.concat(chunks);
      assert.deepEqual(incoming, bytes);
      if (stored.has(url.pathname)) {
        res.writeHead(412, { 'content-type': 'application/xml' });
        res.end('<Error><Code>PreconditionFailed</Code><Message>synthetic</Message></Error>');
      } else {
        stored.set(url.pathname, incoming);
        res.writeHead(200, { etag: '"synthetic-not-sha256"' });
        res.end();
      }
      return;
    }
    assert.equal(req.method, 'GET');
    events.push('get');
    assert.ok(stored.has(url.pathname));
    const original = stored.get(url.pathname);
    const outgoing = corruptRead
      ? Buffer.concat([original.subarray(0, -1), Buffer.from('x')])
      : original;
    res.writeHead(200, { 'content-length': outgoing.length, etag: '"synthetic-not-sha256"' });
    res.end(outgoing);
  } catch (error) {
    fixtureFailure = error;
    console.error('SYNTHETIC_TLS_FIXTURE_ASSERTION', error.message);
    res.writeHead(500);
    res.end();
  }
});
const root = await mkdtemp(join(tmpdir(), 'mudra-storage-integration-'));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert.ok(address && typeof address === 'object');
const storage = createS3Storage({
  endpoint: 'https://127.0.0.1:' + address.port,
  region: 'auto',
  bucket: 'probe-bucket',
  accessKeyId: 'synthetic-access',
  secretAccessKey: 'synthetic-secret',
  maxBytes: 1000,
  timeoutMs: 5000,
});
const identity = newObjectIdentity('ORIGINAL');
async function run(id, input = bytes) {
  return stageAndInspectUpload(
    Readable.from([input.subarray(0, 3), input.subarray(3)]),
    storage,
    { identity: id, scratchRoot: root, maxBytes: 1000, timeoutMs: 10000, signal: new AbortController().signal },
    async (receipt) => {
      events.push('record');
      assert.deepEqual(receipt, expected);
    },
    async (directory) => {
      events.push('inspect');
      assert.deepEqual(await readFile(join(directory, 'input.pdf')), bytes);
      return 'synthetic-inspection';
    },
  );
}
try {
  assert.deepEqual(await run(identity), {
    kind: 'inspected', receipt: expected, inspection: 'synthetic-inspection',
  });
  assert.deepEqual(events.splice(0), ['record', 'put', 'get', 'inspect']);
  assert.deepEqual(await readdir(root), []);

  assert.deepEqual(await run(identity), { kind: 'reconciliation-required', reason: 'exists' });
  assert.deepEqual(events.splice(0), ['record', 'put']);
  assert.deepEqual(await readdir(root), []);
  assert.equal(stored.size, 1);

  corruptRead = true;
  assert.deepEqual(await run(newObjectIdentity('ORIGINAL')), {
    kind: 'reconciliation-required', reason: 'readback',
  });
  assert.deepEqual(events.splice(0), ['record', 'put', 'get']);
  assert.deepEqual(await readdir(root), []);
  assert.deepEqual(stored.get('/probe-bucket/' + identity.key), bytes);

  assert.deepEqual(await run(newObjectIdentity('ORIGINAL'), Buffer.from('invalid')), {
    kind: 'ingress-rejected', code: 'INVALID_SIGNATURE',
  });
  assert.deepEqual(events, []);
  assert.deepEqual(await readdir(root), []);
  assert.ifError(fixtureFailure);
  console.log('S3_ADAPTER_UPLOAD_TLS_READBACK_PASS');
} finally {
  storage.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await rm(root, { recursive: true, force: true });
}
