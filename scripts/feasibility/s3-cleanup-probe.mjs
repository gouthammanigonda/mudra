import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { performance } from 'node:perf_hooks';
import { createS3CleanupProvider } from '../../apps/server/dist/infrastructure/cleanup/s3-cleanup-provider.js';
import { createSettlementWorker } from '../../apps/server/dist/infrastructure/cleanup/object-settlement.js';
import { newObjectIdentity } from '../../apps/server/dist/domains/documents/private-object.js';

const [certPath, keyPath] = process.argv.slice(2);
assert.ok(certPath && keyPath);

const target = newObjectIdentity('ORIGINAL');
const sibling = { key: `${target.key}-sibling` };
const sentinel = newObjectIdentity('ORIGINAL');

/** @type {Array<{ key: string; versionId: string; kind: 'version' | 'delete-marker' }>} */
let versions = [
  { key: target.key, versionId: 'v1', kind: 'version' },
  { key: target.key, versionId: 'v2', kind: 'version' },
  { key: target.key, versionId: 'dm-1', kind: 'delete-marker' },
  { key: sibling.key, versionId: 'sib-1', kind: 'version' },
  { key: sentinel.key, versionId: 'sent-1', kind: 'version' },
];
/** @type {Array<{ key: string; uploadId: string }>} */
let uploads = [];
let oracleImpl = async () => 'settled';
let failNextDeleteAfterApplying = false;
let injectLatePutAfterDelete = false;
let faultMode = 'none';
let deleteCalls = 0;
let listCalls = 0;
let fixtureFailure;

const xmlEscape = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function renderVersionsXml(prefix, pageItems, truncated, nextKey, nextVersion) {
  const versionXml = pageItems
    .filter((item) => item.kind === 'version')
    .map(
      (item) =>
        `<Version><Key>${xmlEscape(item.key)}</Key><VersionId>${xmlEscape(item.versionId)}</VersionId><IsLatest>true</IsLatest></Version>`,
    )
    .join('');
  const markerXml = pageItems
    .filter((item) => item.kind === 'delete-marker')
    .map(
      (item) =>
        `<DeleteMarker><Key>${xmlEscape(item.key)}</Key><VersionId>${xmlEscape(item.versionId)}</VersionId><IsLatest>true</IsLatest></DeleteMarker>`,
    )
    .join('');
  let continuation = '';
  if (truncated) {
    if (nextKey !== undefined) {
      continuation += `<NextKeyMarker>${xmlEscape(nextKey)}</NextKeyMarker>`;
    }
    if (nextVersion !== undefined) {
      continuation += `<NextVersionIdMarker>${xmlEscape(nextVersion)}</NextVersionIdMarker>`;
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?><ListVersionsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>probe-bucket</Name><Prefix>${xmlEscape(prefix)}</Prefix><IsTruncated>${truncated}</IsTruncated>${continuation}${versionXml}${markerXml}</ListVersionsResult>`;
}

function renderUploadsXml(prefix, matches) {
  const uploadXml = matches
    .map(
      (item) =>
        `<Upload><Key>${xmlEscape(item.key)}</Key><UploadId>${xmlEscape(item.uploadId)}</UploadId></Upload>`,
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><ListMultipartUploadsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Bucket>probe-bucket</Bucket><Prefix>${xmlEscape(prefix)}</Prefix><IsTruncated>false</IsTruncated>${uploadXml}</ListMultipartUploadsResult>`;
}

// Synthetic loopback TLS peer for protocol verification only (not live OCI evidence).
const server = createServer(
  { cert: await readFile(certPath), key: await readFile(keyPath) },
  (req, res) => {
    try {
      const url = new URL(req.url, 'https://127.0.0.1');
      assert.match(req.headers.authorization ?? '', /^AWS4-HMAC-SHA256 /);
      const auth = String(req.headers.authorization);

      if (req.method === 'GET' && url.searchParams.has('uploads')) {
        assert.ok(auth.includes('Credential=verify-access/'));
        const prefix = url.searchParams.get('prefix') ?? '';
        const matches = uploads.filter((item) => item.key.startsWith(prefix));
        res.writeHead(200, { 'content-type': 'application/xml' });
        res.end(renderUploadsXml(prefix, matches));
        return;
      }

      if (req.method === 'GET' && url.searchParams.has('versions')) {
        assert.ok(auth.includes('Credential=verify-access/'));
        listCalls += 1;
        const prefix = url.searchParams.get('prefix') ?? '';
        if (faultMode === 'forbidden') {
          res.writeHead(403, { 'content-type': 'application/xml' });
          res.end('<Error><Code>AccessDenied</Code></Error>');
          return;
        }
        if (faultMode === 'missing-version-marker') {
          res.writeHead(200, { 'content-type': 'application/xml' });
          res.end(
            renderVersionsXml(
              prefix,
              [{ key: target.key, versionId: 'v1', kind: 'version' }],
              true,
              target.key,
              undefined,
            ),
          );
          return;
        }
        if (faultMode === 'out-of-prefix-marker') {
          res.writeHead(200, { 'content-type': 'application/xml' });
          res.end(
            renderVersionsXml(
              prefix,
              [{ key: target.key, versionId: 'v1', kind: 'version' }],
              true,
              sentinel.key,
              'sent-1',
            ),
          );
          return;
        }
        if (faultMode === 'skip-version-marker') {
          res.writeHead(200, { 'content-type': 'application/xml' });
          res.end(
            renderVersionsXml(
              prefix,
              [{ key: target.key, versionId: 'v1', kind: 'version' }],
              true,
              target.key,
              'unseen-v99',
            ),
          );
          return;
        }
        const matching = versions
          .filter((item) => item.key.startsWith(prefix))
          .sort((a, b) =>
            a.key === b.key ? a.versionId.localeCompare(b.versionId) : a.key.localeCompare(b.key),
          );
        const keyMarker = url.searchParams.get('key-marker');
        const versionMarker = url.searchParams.get('version-id-marker');
        let start = 0;
        if (keyMarker && versionMarker) {
          const idx = matching.findIndex(
            (item) => item.key === keyMarker && item.versionId === versionMarker,
          );
          start = idx >= 0 ? idx + 1 : matching.length;
        }
        // Serve 2 items per page to exercise multi-page continuation.
        const pageItems = matching.slice(start, start + 2);
        const truncated = start + 2 < matching.length;
        const last = pageItems.at(-1);
        res.writeHead(200, { 'content-type': 'application/xml' });
        res.end(
          renderVersionsXml(
            prefix,
            pageItems,
            truncated,
            truncated ? last?.key : undefined,
            truncated ? last?.versionId : undefined,
          ),
        );
        return;
      }

      if (req.method === 'DELETE') {
        assert.ok(auth.includes('Credential=cleanup-access/'));
        deleteCalls += 1;
        const prefix = '/probe-bucket/';
        assert.ok(url.pathname.startsWith(prefix));
        const key = url.pathname.slice(prefix.length);
        const versionId = url.searchParams.get('versionId');
        assert.equal(key, target.key);
        assert.ok(versionId);
        versions = versions.filter((item) => !(item.key === key && item.versionId === versionId));
        if (injectLatePutAfterDelete) {
          injectLatePutAfterDelete = false;
          versions.push({ key: target.key, versionId: 'late-put-v3', kind: 'version' });
        }
        if (failNextDeleteAfterApplying) {
          failNextDeleteAfterApplying = false;
          res.writeHead(500);
          res.end();
          return;
        }
        res.writeHead(204);
        res.end();
        return;
      }

      throw new Error(`Unexpected request ${req.method} ${url.pathname}${url.search}`);
    } catch (error) {
      fixtureFailure = error;
      console.error('SYNTHETIC_CLEANUP_TLS_ASSERTION', error.message);
      res.writeHead(500);
      res.end();
    }
  },
);

server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert.ok(address && typeof address === 'object');

const provider = createS3CleanupProvider(
  {
    endpoint: `https://127.0.0.1:${address.port}`,
    region: 'auto',
    bucket: 'probe-bucket',
    cleanup: { accessKeyId: 'cleanup-access', secretAccessKey: 'cleanup-secret' },
    verification: { accessKeyId: 'verify-access', secretAccessKey: 'verify-secret' },
    forbiddenAccessKeyIds: ['writer-access', 'ledger-access'],
    requestTimeoutMs: 250,
    operationTimeoutMs: 1000,
    maxPages: 10,
    maxEntriesScanned: 100,
    maxTargetsPerRemoval: 20,
  },
  (obj, attempt, sig) => oracleImpl(obj, attempt, sig),
);

const intent = {
  kind: 'account-deletion',
  accountId: randomUUID(),
  intentId: randomUUID(),
  preparedAt: '2026-12-22T00:00:00.000Z',
};
const attemptId = randomUUID();
const attempt = { attemptId, objectId: target.id, intent };
const claim = { jobId: randomUUID(), owner: 'tls-probe-worker', fence: '1' };
const snapshot = {
  binding: structuredClone(attempt),
  claim: { ...claim },
  leaseActive: true,
  key: target.key,
  kind: 'ORIGINAL',
  state: 'VERIFIED',
  due: true,
  files: 0,
  reservations: 0,
  attempts: 0,
  marks: 0,
  finals: 0,
  inventoryComplete: true,
  writesClosed: true,
};
let absenceRecorded = 0;
const worker = createSettlementWorker(
  {
    async readDurableAccountIntent() {
      return intent;
    },
  },
  {
    async locked(_attempt, _claim, work) {
      return work(snapshot, {
        async markDeleting() {
          snapshot.state = 'DELETING';
          return true;
        },
        async recordAbsence() {
          absenceRecorded += 1;
          return true;
        },
      });
    },
  },
  provider,
);

const signal = new AbortController().signal;

try {
  // 1. Empty multipart list with unknown settlement oracle must stay pending.
  oracleImpl = async () => 'unknown';
  assert.equal(await worker(attempt, claim, signal), 'pending');
  assert.equal(deleteCalls, 0);
  assert.equal(absenceRecorded, 0);

  // 2. Oracle that ignores cancellation and never resolves returns pending within budget.
  oracleImpl = () => new Promise(() => {});
  const hangStart = performance.now();
  assert.equal(await worker(attempt, claim, signal), 'pending');
  assert.ok(performance.now() - hangStart < 500);
  assert.equal(deleteCalls, 0);

  // 3. Active multipart upload for exact key blocks settlement.
  oracleImpl = async () => 'settled';
  uploads = [{ key: target.key, uploadId: 'active-1' }];
  assert.equal(await worker(attempt, claim, signal), 'pending');
  assert.equal(deleteCalls, 0);

  // 4. Sibling-only multipart upload does not block; incomplete marker pair denies removal.
  uploads = [{ key: sibling.key, uploadId: 'sib-u1' }];
  faultMode = 'missing-version-marker';
  assert.equal(await worker(attempt, claim, signal), 'pending');
  assert.equal(deleteCalls, 0);

  // 5. Out-of-prefix and forward-skipping continuation markers deny removal.
  faultMode = 'out-of-prefix-marker';
  assert.equal(await worker(attempt, claim, signal), 'pending');
  assert.equal(deleteCalls, 0);

  faultMode = 'skip-version-marker';
  assert.equal(await worker(attempt, claim, signal), 'pending');
  assert.equal(deleteCalls, 0);

  // 6. AccessDenied on ListObjectVersions fails closed.
  faultMode = 'forbidden';
  assert.equal(await worker(attempt, claim, signal), 'pending');
  assert.equal(deleteCalls, 0);
  faultMode = 'none';

  // 7. Caller abort stops immediately before destructive work.
  const aborted = new AbortController();
  aborted.abort();
  assert.equal(await worker(attempt, claim, aborted.signal), 'pending');
  assert.equal(deleteCalls, 0);

  // 8. Unacknowledged removal after delete on peer returns pending and keeps remaining versions.
  failNextDeleteAfterApplying = true;
  assert.equal(await worker(attempt, claim, signal), 'pending');
  assert.equal(deleteCalls, 1);
  assert.equal(absenceRecorded, 0);
  assert.ok(versions.some((item) => item.key === target.key && item.versionId === 'v2'));
  assert.ok(versions.some((item) => item.key === target.key && item.versionId === 'dm-1'));
  assert.ok(versions.some((item) => item.key === sibling.key && item.versionId === 'sib-1'));
  assert.ok(versions.some((item) => item.key === sentinel.key && item.versionId === 'sent-1'));

  // 9. Late ordinary PUT arriving during retry delete keeps worker pending.
  injectLatePutAfterDelete = true;
  assert.equal(await worker(attempt, claim, signal), 'pending');
  assert.equal(absenceRecorded, 0);

  // 10. Fence loss after cleanup stops before recording absence.
  const listCallsBeforeStep10 = listCalls;
  let flippedDuringVerify = false;
  oracleImpl = async () => {
    // remove() and verify() each increment listCalls; flip right after verify()'s list returns.
    if (listCalls >= listCallsBeforeStep10 + 2) {
      flippedDuringVerify = true;
      return 'unknown';
    }
    return 'settled';
  };
  assert.equal(await worker(attempt, claim, signal), 'pending');
  assert.equal(flippedDuringVerify, true);
  assert.equal(absenceRecorded, 0);

  // 11. Final clean retry verifies absence across all versions while preserving sibling/sentinel.
  oracleImpl = async () => 'settled';
  assert.equal(await worker(attempt, claim, signal), 'absence-recorded');
  assert.equal(absenceRecorded, 1);
  assert.ok(listCalls >= 5);
  assert.deepEqual(
    versions.map((item) => ({ key: item.key, versionId: item.versionId })),
    [
      { key: sibling.key, versionId: 'sib-1' },
      { key: sentinel.key, versionId: 'sent-1' },
    ],
  );
  assert.ifError(fixtureFailure);
  console.log('S3_CLEANUP_SYNTHETIC_TLS_PROTOCOL_PASS');
} finally {
  provider.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
