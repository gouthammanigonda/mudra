import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';

const bytes = Buffer.from('%PDF-1.7\nsynthetic storage bytes\n%%EOF\n');
const digest = createHash('sha256').update(bytes).digest('hex');
const key = 'v1/original/35ed2dd7-e23c-46f5-bfaa-56bd24b6091a';
let stored;
let failure;
let requests = 0;

// Loopback protocol fixture only, not an implementation of a Mudra API or proof of provider behavior.
const server = createServer(async (req, res) => {
  try {
    requests++;
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    assert.equal(url.pathname, '/probe-bucket/' + key);
    for (const [name, value] of url.searchParams) {
      assert.equal(name, 'x-id');
      assert.equal(value, req.method === 'PUT' ? 'PutObject' : 'GetObject');
    }
    assert.match(req.headers.authorization ?? '', /^AWS4-HMAC-SHA256 /);
    if (req.method === 'PUT') {
      assert.equal(req.headers['if-none-match'], '*');
      assert.equal(Number(req.headers['content-length']), bytes.length);
      assert.equal(req.headers['x-amz-sdk-checksum-algorithm'], undefined);
      assert.equal(req.headers['x-amz-trailer'], undefined);
      const chunks = [];
      let count = 0;
      for await (const chunk of req) {
        count += chunk.length;
        assert.ok(count <= bytes.length);
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks);
      assert.deepEqual(body, bytes);
      if (stored) {
        res.writeHead(412, { 'content-type': 'application/xml' });
        res.end('<Error><Code>PreconditionFailed</Code><Message>synthetic</Message></Error>');
      } else {
        stored = body;
        res.writeHead(200, { etag: '"synthetic-not-sha256"' });
        res.end();
      }
      return;
    }
    assert.equal(req.method, 'GET');
    assert.ok(stored);
    res.writeHead(200, { 'content-length': stored.length, etag: '"synthetic-not-sha256"' });
    res.end(stored);
  } catch (error) {
    failure = error;
    console.error('SYNTHETIC_FIXTURE_ASSERTION', error.message);
    res.writeHead(500);
    res.end();
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert.ok(address && typeof address === 'object');
const client = new S3Client({
  endpoint: 'http://127.0.0.1:' + address.port,
  region: 'auto',
  forcePathStyle: true,
  credentials: { accessKeyId: 'synthetic-access', secretAccessKey: 'synthetic-secret' },
  maxAttempts: 1,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});
function put() {
  return client.send(new PutObjectCommand({
    Bucket: 'probe-bucket', Key: key, IfNoneMatch: '*',
    Body: Readable.from([bytes.subarray(0, 5), bytes.subarray(5)]),
    ContentLength: bytes.length, ContentType: 'application/pdf',
  }), { abortSignal: AbortSignal.timeout(5000) });
}
try {
  await put();
  assert.ifError(failure);
  await assert.rejects(put(), (error) => error?.$metadata?.httpStatusCode === 412);
  const response = await client.send(new GetObjectCommand({
    Bucket: 'probe-bucket', Key: key,
  }), { abortSignal: AbortSignal.timeout(5000) });
  assert.equal(response.ContentLength, bytes.length);
  assert.ok(response.Body instanceof Readable);
  const hash = createHash('sha256');
  let count = 0;
  for await (const chunk of response.Body) {
    count += chunk.length;
    assert.ok(count <= bytes.length);
    hash.update(chunk);
  }
  assert.equal(count, bytes.length);
  assert.equal(hash.digest('hex'), digest);
  assert.equal(requests, 3);
  assert.ifError(failure);
  console.log('S3_SDK_LOOPBACK_CONDITIONAL_STREAM_PASS');
} finally {
  client.destroy();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
