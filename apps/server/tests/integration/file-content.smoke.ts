import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createFileContentComposition } from '../../src/app/file-content-router.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createDatabase, databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { resolveOwnerDraftOriginal } from '../../src/infrastructure/database/owner-original-read.js';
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

const db = createDatabase(config);
const pool = createPool(databasePoolOptions(config));
const bucket = 'synthetic-content';
const pdfBytes = Buffer.from(
  '%PDF-1.4\n1 0 obj<<>>endobj\n' + '% synthetic pdf bytes\n'.repeat(200) + '%%EOF\n',
);
const pdfSha = createHash('sha256').update(pdfBytes).digest('hex');
const objects = new Map<string, Buffer>();
let corruptMode: 'none' | 'bad-range' | 'truncate' = 'none';

const s3Server = createServer(
  { cert: await readFile(certPath), key: await readFile(keyPath) },
  (req, res) => {
    const key = decodeURIComponent((req.url ?? '').replace(`/${bucket}/`, '').split('?')[0]!);
    const body = objects.get(key);
    if (!body) {
      res.writeHead(404).end();
      return;
    }
    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d+)-(\d+)$/.exec(range);
      if (!match) {
        res.writeHead(416).end();
        return;
      }
      const start = Number(match[1]);
      const end = Number(match[2]);
      const slice = body.subarray(start, end + 1);
      if (corruptMode === 'bad-range') {
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${body.length + 1}`,
          'Content-Length': String(slice.length),
        });
        res.end(slice);
        return;
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${body.length}`,
        'Content-Length': String(slice.length),
      });
      res.end(slice);
      return;
    }
    if (corruptMode === 'truncate') {
      res.writeHead(200, { 'Content-Length': String(body.length) });
      res.end(body.subarray(0, body.length - 5));
      return;
    }
    res.writeHead(200, { 'Content-Length': String(body.length) });
    res.end(body);
  },
);

await new Promise<void>((resolve) => s3Server.listen(0, '127.0.0.1', resolve));
const s3Addr = s3Server.address();
assert.ok(s3Addr && typeof s3Addr !== 'string');
const storage = createS3Storage({
  endpoint: `https://127.0.0.1:${s3Addr.port}`,
  region: 'us-east-1',
  bucket,
  accessKeyId: 'synthetic-key',
  secretAccessKey: 'synthetic-secret',
  maxBytes: 25_000_000,
  timeoutMs: 5000,
});

async function createDraftWithObject(ownerId: string, bytes = pdfBytes, sha = pdfSha) {
  const documentId = randomUUID();
  const fileId = randomUUID();
  const objectId = randomUUID();
  const key = `v1/original/${objectId}`;
  objects.set(key, bytes);
  await sql`INSERT INTO document
    (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,
      last_meaningful_at,created_at,updated_at,retention_config_revision,retention_days,purge_at)
    VALUES (${documentId},${ownerId},'DRAFT',1,1,0,0,UTC_TIMESTAMP(3),
      UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),2,30,UTC_TIMESTAMP(3) + INTERVAL 30 DAY)`.execute(db);
  await sql`INSERT INTO storage_object
    (id,object_key,kind,state,byte_size,sha256,content_type,created_at,verified_at)
    VALUES (${objectId},${key},'ORIGINAL','VERIFIED',${bytes.length},
      UNHEX(${sha}),'application/pdf',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(db);
  await sql`INSERT INTO document_file
    (id,document_id,object_id,filename,position,page_count,created_at)
    VALUES (${fileId},${documentId},${objectId},'unsafe"name.pdf',0,1,UTC_TIMESTAMP(3))`.execute(
    db,
  );
  return { documentId, fileId, objectId, key };
}

try {
  const origin = 'https://mudra.example.invalid';
  const database = pool.promise();
  const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
  const csrf = createAccountCsrf({ database, auth, origin, key: randomBytes(32) });

  const createSession = async (prefix: string) => {
    const email = `${prefix}-${randomUUID()}@content.example.invalid`;
    const signup = await auth.handler(
      new Request(origin + '/api/auth/sign-up/email', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Synthetic content',
          email,
          password: 'Synthetic-content-password-123',
        }),
      }),
    );
    assert.equal(signup.status, 200);
    const cookie = signup.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    const user = (
      await sql<{ id: string }>`SELECT id FROM \`user\` WHERE email = ${email}`.execute(db)
    ).rows[0]!;
    return { userId: user.id, cookie };
  };

  let admissionAllowed = true;
  const composition = createFileContentComposition({
    origin,
    csrf,
    peerMode: 'direct',
    pool,
    storage,
    timeoutMs: 5000,
    acquireAdmission: async () => (admissionAllowed ? () => {} : null),
  });
  const server = createApp(async () => {}, undefined, undefined, undefined, undefined, [
    composition.router,
  ]).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    const base = `http://127.0.0.1:${addr.port}`;

    const owner = await createSession('owner');
    const stranger = await createSession('stranger');
    const draft = await createDraftWithObject(owner.userId);
    const strangerDraft = await createDraftWithObject(stranger.userId);
    const url = `${base}/api/v1/documents/${draft.documentId}/files/${draft.fileId}/content`;
    const get = (headers: Record<string, string> = {}, target = url) =>
      fetch(target, { method: 'GET', headers });

    // Unauthenticated & unverified checks.
    assert.equal((await get()).status, 401);
    assert.equal((await get({ cookie: owner.cookie })).status, 403);
    await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${owner.userId}`.execute(db);
    await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${stranger.userId}`.execute(db);

    // Invalid header/origin/path rejections.
    assert.equal(
      (await get({ cookie: owner.cookie, authorization: 'Bearer synthetic' })).status,
      400,
    );
    assert.equal(
      (await get({ cookie: owner.cookie, origin: 'https://other.example.invalid' })).status,
      403,
    );
    assert.equal((await get({ cookie: owner.cookie }, url + '?token=bad')).status, 400);
    // Stranger cannot probe range length or read owner document.
    assert.equal((await get({ cookie: stranger.cookie, range: 'bytes=999999-' })).status, 404);
    assert.equal(
      (
        await get(
          { cookie: owner.cookie },
          `${base}/api/v1/documents/${draft.documentId}/files/${strangerDraft.fileId}/content`,
        )
      ).status,
      404,
    );

    // Full stream 200 with strict security headers and fixed filename.
    const full = await get({ cookie: owner.cookie });
    assert.equal(full.status, 200);
    assert.equal(full.headers.get('content-type'), 'application/pdf');
    assert.equal(full.headers.get('content-disposition'), 'inline; filename="document.pdf"');
    assert.equal(full.headers.get('accept-ranges'), 'bytes');
    assert.equal(full.headers.get('cache-control'), 'private, no-store');
    assert.equal(full.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(full.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(full.headers.get('etag'), null);
    assert.equal(full.headers.get('last-modified'), null);
    assert.equal(full.headers.get('content-length'), String(pdfBytes.length));
    const fullBytes = Buffer.from(await full.arrayBuffer());
    assert.equal(createHash('sha256').update(fullBytes).digest('hex'), pdfSha);

    // Single-range 206 (explicit, open-ended, suffix).
    for (const [header, start, end] of [
      ['bytes=0-15', 0, 15],
      ['bytes=100-', 100, pdfBytes.length - 1],
      ['bytes=-20', pdfBytes.length - 20, pdfBytes.length - 1],
    ] as const) {
      const partial = await get({ cookie: owner.cookie, range: header });
      assert.equal(partial.status, 206);
      assert.equal(
        partial.headers.get('content-range'),
        `bytes ${start}-${end}/${pdfBytes.length}`,
      );
      assert.equal(partial.headers.get('content-length'), String(end - start + 1));
      assert.equal(partial.headers.get('cache-control'), 'private, no-store');
      assert.deepEqual(Buffer.from(await partial.arrayBuffer()), pdfBytes.subarray(start, end + 1));
    }

    // Unsatisfiable / multi-range / invalid ranges return 416 with total length for authorized owner only.
    for (const badRange of [
      'bytes=0-1, 2-3',
      'items=0-5',
      'bytes=999999-',
      'bytes=10-5',
      'bytes=-0',
    ]) {
      const rejected = await get({ cookie: owner.cookie, range: badRange });
      assert.equal(rejected.status, 416);
      assert.equal(rejected.headers.get('content-range'), `bytes */${pdfBytes.length}`);
      assert.equal((await rejected.arrayBuffer()).byteLength, 0);
    }

    // Admission saturation returns 503 cleanly and recovers.
    admissionAllowed = false;
    assert.equal((await get({ cookie: owner.cookie })).status, 503);
    admissionAllowed = true;

    // Provider Content-Range mismatch fails closed before committing bytes.
    corruptMode = 'bad-range';
    assert.equal((await get({ cookie: owner.cookie, range: 'bytes=0-15' })).status, 503);
    corruptMode = 'none';

    // Mid-stream truncation aborts the HTTP stream without completing cleanly.
    corruptMode = 'truncate';
    await assert.rejects(async () => {
      const resp = await get({ cookie: owner.cookie });
      await resp.arrayBuffer();
    });
    corruptMode = 'none';

    // delete_after returns 503 (storage object unavailable), while non-DRAFT lifecycle and deletion fence return 404.
    await sql`UPDATE storage_object SET delete_after = UTC_TIMESTAMP(3)
      WHERE id = ${draft.objectId}`.execute(db);
    assert.equal((await get({ cookie: owner.cookie })).status, 503);
    await sql`UPDATE storage_object SET delete_after = NULL WHERE id = ${draft.objectId}`.execute(
      db,
    );
    await sql`UPDATE document SET status = 'AWAITING', activated_at = UTC_TIMESTAMP(3)
      WHERE id = ${draft.documentId}`.execute(db);
    assert.equal((await get({ cookie: owner.cookie })).status, 404);

    const fenceOwner = await createSession('fence');
    await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${fenceOwner.userId}`.execute(db);
    const fencedDraft = await createDraftWithObject(fenceOwner.userId);
    const fenceSession = (
      await sql<{ id: string }>`SELECT id FROM session WHERE userId = ${fenceOwner.userId}`.execute(
        db,
      )
    ).rows[0]!;
    assert.ok(
      await prepareDeletionFence(
        pool,
        { userId: fenceOwner.userId, sessionId: fenceSession.id },
        async () => true,
      ),
    );
    // prepareDeletionFence revokes all account sessions, so HTTP rejects with 401 AUTHENTICATION_REQUIRED.
    const fencedResponse = await get(
      { cookie: fenceOwner.cookie },
      `${base}/api/v1/documents/${fencedDraft.documentId}/files/${fencedDraft.fileId}/content`,
    );
    assert.equal(fencedResponse.status, 401);
    const fencedBody = (await fencedResponse.json()) as { error?: { code?: string } };
    assert.equal(fencedBody.error?.code, 'AUTHENTICATION_REQUIRED');
    // Independently verify the deletion fence denies file resolution even if called directly.
    assert.deepEqual(
      await resolveOwnerDraftOriginal(
        pool,
        { userId: fenceOwner.userId, sessionId: fenceSession.id },
        fencedDraft.documentId,
        fencedDraft.fileId,
      ),
      { kind: 'denied' },
    );

    assert.equal(await composition.stopAndDrain(1000), true);
    console.info('WP0403_FILE_CONTENT_STREAM_HTTP_PASS');
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
} finally {
  storage.close();
  await new Promise<void>((resolve, reject) =>
    s3Server.close((error) => (error ? reject(error) : resolve())),
  );
  await pool.promise().end();
  await db.destroy();
}
