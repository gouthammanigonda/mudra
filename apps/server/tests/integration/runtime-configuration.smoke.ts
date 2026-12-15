import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { Kysely, MysqlDialect, sql } from 'kysely';
import { createPool } from 'mysql2';
import { loadConfig } from '../../src/app/config.js';
import { createConfiguredServer } from '../../src/app/configured-server.js';
import { stopConfiguredProcess } from '../../src/app/configured-process.js';
import { databasePoolOptions } from '../../src/infrastructure/database/database.js';
import { createRuntimeConfigPrototype } from '../../src/app/runtime-config-prototype.js';
import { verifyAdminHttp } from './runtime-config-admin-http.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { createConfigurationOperator } from '../../src/domains/identity/configuration-operator.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createPasswordChangeAdmission } from '../../src/domains/identity/password-change-admission.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { seedLimits } from '../../src/domains/runtime-config/limits.js';
import { migrateDatabase } from '../../src/infrastructure/database/migrations.js';
import { runtimeConfigMigrations } from '../../src/infrastructure/database/runtime-config-migrations.js';

const config = loadConfig();
assert.equal(config.DB_NAME, 'mudra_cfg_test');
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(process.env.CI, 'true');

const locks = createPool({
  host: config.DB_HOST,
  port: config.DB_PORT,
  database: config.DB_NAME,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  timezone: 'Z',
  connectionLimit: 8,
  queueLimit: 16,
  connectTimeout: 2000,
});
const database = locks.promise();
const db = new Kysely<Record<string, never>>({ dialect: new MysqlDialect({ pool: locks }) });
const origin = 'https://mudra.example.invalid';
const identity = { database, origin, secret: randomBytes(32).toString('hex') };
const auth = createIdentity(identity);
const csrfKey = randomBytes(32);
const rateKey = randomBytes(32);
const csrf = createAccountCsrf({ ...identity, auth, key: csrfKey });
const password = 'Synthetic-only-passphrase-123';
const advisory = '/api/v1/config/limits';
const update = '/api/v1/admin/config/limits';
const history = '/api/v1/admin/config/history';

async function fixture(name: string, verified = true) {
  const signup = await auth.handler(
    new Request(origin + '/api/auth/sign-up/email', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email: name + '@example.invalid', name: 'Synthetic', password }),
    }),
  );
  assert.equal(signup.status, 200);
  const cookie = signup.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const { user } = await signup.json();
  if (verified) await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${user.id}`.execute(db);
  const inspected = await csrf.inspect(
    new Request(origin + '/api/auth/get-session', {
      headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
    }),
  );
  assert.ok(inspected);
  const session = await csrf.resolve(new Request(origin + advisory, { headers: { cookie } }));
  assert.ok(session);
  return { cookie, proof: inspected.csrfToken, session };
}

async function denied(response: Response, status: number, code: string) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(response.headers.getSetCookie(), []);
  const { error } = await response.json();
  assert.equal(error.code, code);
  assert.equal(error.requestId, response.headers.get('x-request-id'));
  return error;
}

try {
  assert.equal((await migrateDatabase(db)).length, 6);
  await assert.rejects(sql`SELECT revision FROM runtime_product_config`.execute(db));
  const serverOptions = {
    ...identity,
    db,
    locks,
    gateKey: randomBytes(32),
    rateKey,
    csrfKey,
    peerMode: 'trusted-loopback' as const,
    transport: async () => 'accepted' as const,
  };
  await assert.rejects(createConfiguredServer(serverOptions));
  assert.equal((await migrateDatabase(db, runtimeConfigMigrations)).length, 3);
  assert.equal((await migrateDatabase(db, runtimeConfigMigrations)).length, 0);
  await sql`UPDATE runtime_product_config SET schema_version = 2 WHERE id = 1`.execute(db);
  try {
    await assert.rejects(createConfiguredServer(serverOptions));
  } finally {
    await sql`UPDATE runtime_product_config SET schema_version = 1 WHERE id = 1`.execute(db);
  }
  const configured = await createConfiguredServer(serverOptions);

  const owner = await fixture('cfg-owner');
  const regular = await fixture('cfg-ordinary');
  const unverified = await fixture('cfg-unverified', false);
  const setup = { db, locks, identity, csrfKey, rateKey };
  const ownerId = owner.session.userId;
  const candidate = createRuntimeConfigPrototype({
    ...setup,
    ownerId,
    syntheticPolicy: () => true,
  });
  const otherProcess = createRuntimeConfigPrototype({
    ...setup,
    ownerId,
    syntheticPolicy: () => true,
  });
  const lockedPolicy = createRuntimeConfigPrototype({ ...setup, ownerId });
  let peer = 0;
  const get = (path: string, cookie: string, other: Record<string, string> = {}) =>
    candidate.handle(new Request(origin + path, { headers: { cookie, ...other } }), '192.0.2.1');
  const patch = (
    expectedRevision: string,
    changes: object,
    options: {
      who?: typeof owner;
      secret?: string;
      ip?: string;
      headers?: Record<string, string>;
    } = {},
    target = candidate,
  ) => {
    const who = options.who ?? owner;
    return target.handle(
      new Request(origin + update, {
        method: 'PATCH',
        headers: {
          cookie: who.cookie,
          origin,
          'content-type': 'application/json',
          'x-mudra-csrf': who.proof,
          ...options.headers,
        },
        body: JSON.stringify({
          expectedRevision,
          changes,
          currentPassword: options.secret ?? password,
        }),
      }),
      options.ip ?? '198.51.100.' + ++peer,
    );
  };

  const initial = { revision: '1', limits: seedLimits };
  // Separate fixture protects the existing rate-admission and revision assertions.
  const httpOwner = await fixture('cfg-admin-http-owner');
  const adminCandidate = createRuntimeConfigPrototype({
    ...setup,
    ownerId: httpOwner.session.userId,
  });
  const adminClock = async () =>
    (await sql`SELECT updatedAt FROM session WHERE id = ${httpOwner.session.sessionId}`.execute(db))
      .rows;
  const beforeAdmin = await adminClock();
  await verifyAdminHttp({
    origin,
    owner: httpOwner,
    ordinary: regular,
    password,
    handle: adminCandidate.handle,
  });
  assert.deepEqual(await adminClock(), beforeAdmin);
  console.info('CFG_ADMIN_HTTP_AUTH_PASS');
  // Exercise the same identity session through both routers using one configuration service.
  const http = configured.app.listen(0, '127.0.0.1');
  await once(http, 'listening');
  try {
    const address = http.address();
    assert.ok(address && typeof address !== 'string');
    const base = 'http://127.0.0.1:' + address.port;
    const request = (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set('x-mudra-ingress-peer', '192.0.2.1');
      return fetch(base + path, { ...init, headers });
    };
    // The controlled ingress requires exactly one trusted peer header.
    await denied(
      await fetch(base + advisory, { headers: { cookie: regular.cookie } }),
      403,
      'INVALID_ORIGIN',
    );
    await denied(
      await fetch(base + advisory, {
        headers: { cookie: regular.cookie, 'x-mudra-ingress-peer': '192.0.2.1, 192.0.2.2' },
      }),
      403,
      'INVALID_ORIGIN',
    );
    const sessionClock = async () =>
      (await sql`SELECT updatedAt FROM session WHERE id = ${regular.session.sessionId}`.execute(db))
        .rows;
    const session = await request('/api/auth/get-session', {
      headers: { cookie: regular.cookie, 'x-mudra-csrf': 'bootstrap' },
    });
    assert.equal(session.status, 200);
    assert.equal((await session.json()).data.user.id, regular.session.userId);
    const before = await sessionClock();
    const response = await request(advisory, { headers: { cookie: regular.cookie } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(response.headers.getSetCookie(), []);
    assert.deepEqual(await response.json(), { data: initial });
    assert.deepEqual(await sessionClock(), before);
    await denied(await request(advisory), 401, 'AUTHENTICATION_REQUIRED');
    await denied(
      await request(advisory, { headers: { cookie: unverified.cookie } }),
      403,
      'VERIFICATION_REQUIRED',
    );
    await denied(
      await request(advisory, {
        headers: { cookie: regular.cookie, origin: 'https://other.example.invalid' },
      }),
      403,
      'INVALID_ORIGIN',
    );
    await denied(await request(advisory + '?unexpected=1'), 400, 'INVALID_REQUEST');
    const wrongMethod = await request(advisory, { method: 'PATCH' });
    assert.equal(wrongMethod.headers.get('allow'), 'GET');
    await denied(wrongMethod, 405, 'INVALID_METHOD');
    const duplicateCookie = await new Promise<{
      status: number | undefined;
      cacheControl: string | undefined;
      body: string;
    }>((resolve, reject) => {
      const req = httpRequest(
        base + advisory,
        {
          headers: [
            'Host',
            new URL(base).host,
            'X-Mudra-Ingress-Peer',
            '192.0.2.1',
            'Cookie',
            regular.cookie,
            'Cookie',
            owner.cookie,
          ],
        },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => {
            body += chunk;
          });
          res.once('end', () =>
            resolve({
              status: res.statusCode,
              cacheControl: res.headers['cache-control'],
              body,
            }),
          );
          res.once('error', reject);
        },
      );
      req.once('error', reject);
      req.end();
    });
    assert.equal(duplicateCookie.status, 400);
    assert.equal(duplicateCookie.cacheControl, 'private, no-store');
    assert.equal(JSON.parse(duplicateCookie.body).error.code, 'INVALID_REQUEST');
    const admin = await request(history, { headers: { cookie: owner.cookie } });
    assert.equal(admin.status, 404);
    await admin.arrayBuffer();
    const write = await request(update, {
      method: 'PATCH',
      headers: { cookie: owner.cookie },
    });
    assert.equal(write.status, 404);
    await write.arrayBuffer();
    const revoked = await fixture('cfg-revoked');
    const beforeRevocation = await request(advisory, { headers: { cookie: revoked.cookie } });
    assert.equal(beforeRevocation.status, 200);
    await beforeRevocation.arrayBuffer();
    await sql`DELETE FROM session WHERE id = ${revoked.session.sessionId}`.execute(db);
    await denied(
      await request(advisory, { headers: { cookie: revoked.cookie } }),
      401,
      'AUTHENTICATION_REQUIRED',
    );
    console.info('CFG_READ_HTTP_PASS');
    console.info('CFG_SHARED_IDENTITY_COMPOSITION_PASS');
    const readyPath = '/api/v1/health/ready';
    const livePath = '/api/v1/health/live';
    const ready = await request(readyPath);
    assert.equal(ready.status, 200);
    await ready.arrayBuffer();
    await sql`UPDATE runtime_product_config SET schema_version = 2 WHERE id = 1`.execute(db);
    try {
      // A cached advisory snapshot may remain valid for at most five seconds.
      await delay(5100);
      const unhealthy = await request(readyPath);
      assert.equal(unhealthy.status, 503);
      await unhealthy.arrayBuffer();
      await denied(
        await request(advisory, { headers: { cookie: regular.cookie } }),
        503,
        'TEMPORARY_UNAVAILABLE',
      );
    } finally {
      await sql`UPDATE runtime_product_config SET schema_version = 1 WHERE id = 1`.execute(db);
    }
    const recovered = await request(readyPath);
    assert.equal(recovered.status, 200);
    await recovered.arrayBuffer();
    assert.equal(await configured.stopAndDrain(5000), true);
    const stopped = await request(readyPath);
    assert.equal(stopped.status, 503);
    await stopped.arrayBuffer();
    await denied(
      await request(advisory, { headers: { cookie: regular.cookie } }),
      503,
      'TEMPORARY_UNAVAILABLE',
    );
    await denied(
      await request('/api/auth/get-session', {
        headers: { cookie: regular.cookie, 'x-mudra-csrf': 'bootstrap' },
      }),
      503,
      'TEMPORARY_UNAVAILABLE',
    );
    const live = await request(livePath);
    assert.equal(live.status, 200);
    await live.arrayBuffer();
    console.info('CFG_READ_LIFECYCLE_PASS');
    console.info('CFG_CONFIGURED_SERVER_PASS');
  } finally {
    await new Promise<void>((resolve, reject) => {
      http.close((error) => (error ? reject(error) : resolve()));
    });
  }
  assert.equal(await configured.stopAndDrain(5000), true);
  // Rebinding is a new composition only after the previous operator is drained.
  // Keep separate synthetic users so existing rate and revision tests are unaffected.
  const previousOperator = await fixture('cfg-bind-old');
  const nextOperator = await fixture('cfg-bind-new');
  await assert.rejects(createConfiguredServer({ ...serverOptions, ownerId: ' invalid' }));
  async function verifyBinding(bound: typeof owner, deniedOperator: typeof owner) {
    const composed = await createConfiguredServer({
      ...serverOptions,
      ownerId: bound.session.userId,
    });
    const listener = composed.app.listen(0, '127.0.0.1');
    await once(listener, 'listening');
    try {
      const address = listener.address();
      assert.ok(address && typeof address !== 'string');
      const base = 'http://127.0.0.1:' + address.port;
      const send = (path: string, account: typeof owner, write = false) =>
        fetch(base + path, {
          method: write ? 'PATCH' : 'GET',
          headers: {
            cookie: account.cookie,
            'x-mudra-ingress-peer': '192.0.2.20',
            ...(write
              ? { origin, 'content-type': 'application/json', 'x-mudra-csrf': account.proof }
              : {}),
          },
          ...(write
            ? {
                body: JSON.stringify({
                  expectedRevision: '1',
                  currentPassword: password,
                  changes: { maxPdfFilesPerRequest: 10 },
                }),
              }
            : {}),
        });
      await denied(await send(history, deniedOperator), 404, 'RESOURCE_UNAVAILABLE');
      await denied(await send(update, deniedOperator, true), 404, 'RESOURCE_UNAVAILABLE');
      const allowed = await send(history, bound);
      assert.equal(allowed.status, 200);
      assert.equal((await allowed.json()).data[0].revision, '1');
      const write = await send(update, bound, true);
      assert.equal(write.status, 200);
      assert.deepEqual(await write.json(), { data: initial });
      assert.equal(await composed.stopAndDrain(5000), true);
      await denied(await send(history, bound), 503, 'TEMPORARY_UNAVAILABLE');
      await denied(await send(update, bound, true), 503, 'TEMPORARY_UNAVAILABLE');
    } finally {
      listener.closeAllConnections();
      await new Promise<void>((resolve, reject) => {
        listener.close((error) => (error ? reject(error) : resolve()));
      });
    }
  }
  await verifyBinding(previousOperator, nextOperator);
  await verifyBinding(nextOperator, previousOperator);
  console.info('CFG_OPERATOR_REBIND_LIFECYCLE_PASS');
  // Exercise real pool ownership with the same two-pool layout as the candidate process.
  const normalPool = createPool(databasePoolOptions(config));
  const processDatabase = normalPool.promise();
  const processLocks = createPool(databasePoolOptions(config));
  const processDb = new Kysely<Record<string, never>>({
    dialect: new MysqlDialect({ pool: normalPool }),
  });
  let poolsClosed = false;
  let processListener: ReturnType<typeof configured.app.listen> | undefined;
  try {
    const processApp = await createConfiguredServer({
      ...serverOptions,
      database: processDatabase,
      locks: processLocks,
      db: processDb,
    });
    processListener = processApp.app.listen(0, '127.0.0.1');
    await once(processListener, 'listening');
    const address = processListener.address();
    assert.ok(address && typeof address !== 'string');
    const ready = await fetch('http://127.0.0.1:' + address.port + '/api/v1/health/ready');
    assert.equal(ready.status, 200);
    await ready.arrayBuffer();
    assert.equal(
      await stopConfiguredProcess(
        {
          server: processListener,
          stopAndDrain: processApp.stopAndDrain,
          async closePools() {
            assert.equal(processListener?.listening, false);
            await Promise.all([
              processDb.destroy(),
              new Promise<void>((resolve, reject) =>
                processLocks.end((error) => (error ? reject(error) : resolve())),
              ),
            ]);
            poolsClosed = true;
          },
        },
        5000,
      ),
      true,
    );
    assert.equal(poolsClosed, true);
    await assert.rejects(processDatabase.query('SELECT 1'));
    await assert.rejects(processLocks.promise().query('SELECT 1'));
    console.info('CFG_PROCESS_POOL_SHUTDOWN_PASS');
  } finally {
    if (processListener?.listening) {
      processListener.closeAllConnections();
      await new Promise<void>((resolve) => processListener?.close(() => resolve()));
    }
    if (!poolsClosed) {
      await Promise.allSettled([
        processDb.destroy(),
        new Promise<void>((resolve, reject) =>
          processLocks.end((error) => (error ? reject(error) : resolve())),
        ),
      ]);
    }
  }

  assert.deepEqual(await (await get(advisory, regular.cookie)).json(), { data: initial });
  await denied(await get(advisory, 'guest=synthetic'), 401, 'AUTHENTICATION_REQUIRED');
  await denied(await get(advisory, unverified.cookie), 403, 'VERIFICATION_REQUIRED');
  await denied(
    await get(advisory, owner.cookie, { origin: 'https://other.example.invalid' }),
    403,
    'INVALID_ORIGIN',
  );
  await denied(await get(history, regular.cookie), 404, 'RESOURCE_UNAVAILABLE');
  await denied(
    await get(history + '?beforeRevision=2&beforeRevision=3', owner.cookie),
    400,
    'INVALID_REQUEST',
  );
  const unsupported = await get(update, owner.cookie);
  assert.equal(unsupported.headers.get('allow'), 'PATCH');
  await denied(unsupported, 405, 'INVALID_METHOD');
  const noBinding = createRuntimeConfigPrototype(setup);
  await denied(
    await noBinding.handle(
      new Request(origin + history, { headers: { cookie: owner.cookie } }),
      '192.0.2.1',
    ),
    404,
    'RESOURCE_UNAVAILABLE',
  );
  await denied(await patch('1', {}, {}), 400, 'INVALID_REQUEST');
  await denied(await patch('1', { unknownKey: 1 }), 400, 'INVALID_REQUEST');
  await denied(await patch('1', { maxPdfFilesPerRequest: 11 }), 422, 'VALIDATION_FAILED');
  await denied(await patch('1', { maxPdfFilesPerRequest: 0 }), 422, 'VALIDATION_FAILED');
  await denied(await patch('1', { maxPdfPagesPerRequest: 9 }), 422, 'VALIDATION_FAILED');
  await denied(
    await patch('1', { maxPdfFilesPerRequest: 9 }, {}, lockedPolicy),
    422,
    'VALIDATION_FAILED',
  );
  await denied(
    await patch('1', { maxPdfFilesPerRequest: 9 }, { who: regular }),
    404,
    'RESOURCE_UNAVAILABLE',
  );
  await denied(
    await patch('1', { maxPdfFilesPerRequest: 9 }, { headers: { 'x-mudra-csrf': regular.proof } }),
    403,
    'CSRF_INVALID',
  );
  await denied(
    await patch('1', { maxPdfFilesPerRequest: 9 }, { headers: { 'content-encoding': 'gzip' } }),
    415,
    'UNSUPPORTED_MEDIA',
  );
  await denied(
    await patch('1', { maxPdfFilesPerRequest: 9 }, { secret: 'Invalid-fixture-password' }),
    401,
    'INVALID_CREDENTIALS',
  );
  const tooBig = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(3000));
      controller.enqueue(new Uint8Array(1200));
      controller.close();
    },
  });
  const chunkedRequest = new Request(origin + update, {
    method: 'PATCH',
    headers: { origin, 'content-type': 'application/json', 'transfer-encoding': 'chunked' },
    body: tooBig,
    duplex: 'half',
  } as RequestInit);
  await denied(await candidate.handle(chunkedRequest, '192.0.2.1'), 413, 'REQUEST_TOO_LARGE');

  const sharedPeer = '203.0.113.4';
  const admit = createPasswordChangeAdmission(createRateLimiter(database, rateKey));
  for (let count = 0; count < 5; count++)
    assert.equal((await admit(sharedPeer, ownerId)).allowed, true);
  const limited = await patch('1', { maxPdfFilesPerRequest: 9 }, { ip: sharedPeer });
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  await denied(limited, 429, 'RATE_LIMIT');

  const readClock = async () =>
    (await sql`SELECT updatedAt FROM session WHERE id = ${owner.session.sessionId}`.execute(db))
      .rows;
  const clockBefore = await readClock();
  assert.deepEqual(await otherProcess.limits.readAdvisory(), initial);
  const unchanged = await patch('1', { maxPdfFilesPerRequest: 10 });
  assert.equal(unchanged.status, 200);
  assert.deepEqual(await unchanged.json(), { data: initial });
  const [first, second] = await Promise.all([
    patch('1', { maxPdfFilesPerRequest: 9 }),
    patch('1', { maxPdfFilesPerRequest: 8 }),
  ]);
  assert.deepEqual([first.status, second.status].sort(), [200, 409]);
  const stale = first.status === 409 ? first : second;
  assert.equal((await denied(stale, 409, 'REVISION_CONFLICT')).currentRevision, '2');
  const winner = first.status === 200 ? first : second;
  const { data: active } = await winner.json();
  assert.equal(active.revision, '2');
  assert.deepEqual(await (await get(advisory, owner.cookie)).json(), { data: active });
  assert.deepEqual(await otherProcess.limits.readAdvisory(), initial);
  await db.transaction().execute(async (tx) => {
    assert.deepEqual(await otherProcess.limits.readForAdmission(tx), active);
  });
  const audit = await (await get(history, owner.cookie)).json();
  assert.deepEqual(
    audit.data.map((record: { revision: string }) => record.revision),
    ['2', '1'],
  );
  assert.equal(audit.data[0].actorUserId, ownerId);
  assert.deepEqual(audit.data[0].previousLimits, seedLimits);
  assert.deepEqual(audit.data[0].newLimits, active.limits);
  assert.equal(audit.data[1].actorUserId, null);
  assert.deepEqual(await readClock(), clockBefore);

  const proof = createConfigurationOperator(locks, identity, ownerId);
  await assert.rejects(
    proof(owner.session, owner.cookie, password, async (tx) => {
      const result = await candidate.limits.writeLocked(tx, ownerId, '2', {
        maxPdfFilesPerRequest: 7,
      });
      assert.equal(result.kind, 'changed');
      throw new Error('Synthetic rollback');
    }),
    /Synthetic rollback/,
  );
  assert.equal((await candidate.limits.listHistory()).data[0]?.revision, '2');
  await db.transaction().execute(async (tx) => {
    assert.deepEqual(await candidate.limits.readForAdmission(tx), active);
  });

  const restarted = createRuntimeConfigPrototype({
    ...setup,
    ownerId,
    syntheticPolicy: () => true,
  });
  assert.deepEqual(await restarted.limits.readAdvisory(), active);
  const floor = await (await get(history + '?beforeRevision=1', owner.cookie)).json();
  assert.deepEqual(floor, {
    data: [],
    meta: { oldestRetainedRevision: '1', nextBeforeRevision: null },
  });
  await delay(5000);
  assert.deepEqual(await otherProcess.limits.readAdvisory(), active);

  const expiredDuringMutation = await proof(owner.session, owner.cookie, password, async (tx) => {
    const result = await candidate.limits.writeLocked(tx, ownerId, '2', {
      maxPdfFilesPerRequest: 7,
    });
    assert.equal(result.kind, 'changed');
    // Advance the synthetic session's deadline inside the guarded transaction.
    await sql`UPDATE session SET expiresAt = CURRENT_TIMESTAMP(3)
      WHERE id = ${owner.session.sessionId}`.execute(tx);
    return result;
  });
  assert.equal(expiredDuringMutation.kind, 'unauthenticated');
  assert.equal((await candidate.limits.listHistory()).data[0]?.revision, '2');

  // Give the ledger a large valid checkpoint to verify BigInt arithmetic and exact keyset cuts.
  const beforeMax = 18446744073709551614n;
  const firstRetained = beforeMax - 999n;
  const fixtureLimits = JSON.stringify(active.limits);
  await db.transaction().execute(async (tx) => {
    await sql`INSERT INTO runtime_product_config_history
      (revision, schema_version, actor_user_id, changed_at, previous_limits_json, new_limits_json)
      WITH RECURSIVE steps (offset_value) AS
        (SELECT 0 UNION ALL SELECT offset_value + 1 FROM steps WHERE offset_value < 999)
      SELECT CAST(${firstRetained.toString()} AS UNSIGNED) + offset_value, 1, ${ownerId}, UTC_TIMESTAMP(3),
        ${fixtureLimits}, ${fixtureLimits} FROM steps`.execute(tx);
    await sql`UPDATE runtime_product_config SET revision = ${beforeMax.toString()} WHERE id = 1`.execute(
      tx,
    );
  });
  const maximum = await patch(beforeMax.toString(), { maxPdfFilesPerRequest: 7 });
  assert.equal(maximum.status, 200);
  assert.equal((await maximum.json()).data.revision, '18446744073709551615');
  const maxHistory = await candidate.limits.listHistory();
  assert.equal(maxHistory.data.length, 25);
  assert.equal(maxHistory.data[0]?.revision, '18446744073709551615');
  assert.equal(maxHistory.meta.oldestRetainedRevision, (firstRetained + 1n).toString());
  assert.equal(maxHistory.meta.nextBeforeRevision, (beforeMax - 23n).toString());
  const nextPage = await candidate.limits.listHistory(
    maxHistory.meta.nextBeforeRevision ?? undefined,
  );
  assert.equal(nextPage.data[0]?.revision, (beforeMax - 24n).toString());
  await denied(
    await patch('18446744073709551615', { maxPdfFilesPerRequest: 6 }),
    503,
    'TEMPORARY_UNAVAILABLE',
  );

  await sql`DELETE FROM session WHERE id = ${owner.session.sessionId}`.execute(db);
  await denied(await get(history, owner.cookie), 401, 'AUTHENTICATION_REQUIRED');
  await denied(
    await patch('18446744073709551615', { maxPdfFilesPerRequest: 7 }),
    401,
    'AUTHENTICATION_REQUIRED',
  );
  console.log(
    'Runtime configuration migration, HTTP, authorization, versions, audit, rollback and cache smoke passed',
  );
} finally {
  await db.destroy();
}
