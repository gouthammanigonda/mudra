import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { getPresetEditableTheme } from '@mudra/design-tokens';
import { createPool } from 'mysql2';
import type { RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { createThemeHttpBoundary } from '../../src/domains/themes/theme-http-boundary.js';
import { createThemeFingerprinter } from '../../src/domains/themes/theme-idempotency.js';
import { databasePoolOptions } from '../../src/infrastructure/database/database.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
const pool = createPool(databasePoolOptions(config));
const database = pool.promise();
const origin = 'https://mudra.example.invalid';
const base = origin + '/api/v1/themes';
const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
const csrf = createAccountCsrf({ database, auth, origin, key: randomBytes(32) });
const limiter = createRateLimiter(database, randomBytes(32));
const fingerprinter = createThemeFingerprinter(randomBytes(32));
const boundary = createThemeHttpBoundary({
  pool,
  csrf,
  limiter,
  origin,
  fingerprinter,
  readPolicy: { name: 'theme-http-fixture-read', limit: 30, windowSeconds: 3600 },
  writePolicy: { name: 'theme-http-fixture-write', limit: 30, windowSeconds: 3600 },
  maxBodyBytes: 4096,
  bodyBudgetMs: 3000,
});
const tokens = { ...getPresetEditableTheme('Light'), uiFamily: 'system' };

async function account() {
  const signup = await auth.handler(
    new Request(origin + '/api/auth/sign-up/email', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Synthetic theme HTTP',
        email: randomUUID() + '@theme.example.invalid',
        password: 'Synthetic-theme-password-123',
      }),
    }),
  );
  assert.equal(signup.status, 200);
  const cookie = signup.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const request = new Request(origin + '/api/auth/get-session', {
    headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
  });
  const context = await csrf.resolve(request);
  const proof = await csrf.bootstrap(request);
  assert.ok(context && proof);
  assert.equal(context.emailVerified, false);
  return { ...context, cookie, proof };
}

type Account = Awaited<ReturnType<typeof account>>;
function request(
  method: string,
  path: string,
  user: Account,
  body?: unknown,
  extra: Record<string, string> = {},
) {
  return boundary(
    new Request(base + path, {
      method,
      headers: {
        cookie: user.cookie,
        origin,
        'x-mudra-csrf': user.proof,
        'content-type': 'application/json',
        ...extra,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
}
async function result(response: Response, status: number, code?: string) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.getSetCookie().length, 0);
  const body = await response.json();
  if (code) {
    assert.deepEqual(Object.keys(body), ['error']);
    assert.equal(body.error.code, code);
    assert.equal(body.error.requestId, response.headers.get('x-request-id'));
  } else {
    assert.deepEqual(Object.keys(body), ['data']);
  }
  return body.data;
}

try {
  // The preceding disposable repository fixture installs isolated theme DDL.
  // Use the real library cookie, CSRF proof, durable limiter and shared DB guard.
  const owner = await account();
  const other = await account();
  const clock = async () => {
    const [rows] = await database.execute<RowDataPacket[]>(
      'SELECT createdAt, updatedAt, expiresAt FROM session WHERE id = ?',
      [owner.sessionId],
    );
    return rows[0];
  };
  const before = await clock();
  await result(await boundary(new Request(base)), 401, 'AUTHENTICATION_REQUIRED');
  const initial = await result(await request('GET', '', owner), 200);
  assert.deepEqual(initial, {
    themes: [],
    preference: { mode: 'PRESET', presetId: 'Light', revision: '0' },
    schemaVersion: 1,
  });
  const create = {
    name: 'HTTP theme',
    basePreset: 'Light',
    schemaVersion: 1,
    tokens,
    apply: true,
    expectedPreferenceRevision: '0',
  };
  const key = randomUUID();
  const headers = { 'idempotency-key': key };
  await result(await request('POST', '', owner, create), 400, 'INVALID_REQUEST');
  await result(
    await request('POST', '', owner, create, {
      ...headers,
      origin: 'https://other.example.invalid',
    }),
    403,
    'INVALID_ORIGIN',
  );
  await result(
    await request('POST', '', owner, create, { ...headers, 'x-mudra-csrf': other.proof }),
    403,
    'CSRF_INVALID',
  );
  await result(
    await request('POST', '', owner, create, { ...headers, 'content-type': 'text/plain' }),
    415,
    'UNSUPPORTED_MEDIA',
  );
  await result(
    await request('POST', '', owner, { ...create, name: 'X'.repeat(5000) }, headers),
    413,
    'REQUEST_TOO_LARGE',
  );
  await result(
    await request('POST', '', owner, { ...create, schemaVersion: 2 }, headers),
    422,
    'VALIDATION_FAILED',
  );
  const created = await result(await request('POST', '', owner, create, headers), 201);
  const path = '/' + created.theme.id;
  assert.deepEqual(await result(await request('POST', '', owner, create, headers), 201), created);
  await result(
    await request('POST', '', owner, { ...create, name: 'Changed' }, headers),
    409,
    'IDEMPOTENCY_CONFLICT',
  );
  const update = {
    expectedRevision: '1',
    expectedPreferenceRevision: '1',
    name: 'Renamed HTTP',
    tokens,
    apply: false,
  };
  await result(await request('PUT', path, other, update), 404, 'RESOURCE_UNAVAILABLE');
  const updated = await result(await request('PUT', path, owner, update), 200);
  assert.equal(updated.theme.revision, '2');
  await result(await request('PUT', path, owner, update), 409, 'REVISION_CONFLICT');
  const choice = await result(
    await request('PUT', '/preference', owner, {
      expectedRevision: '1',
      preference: { mode: 'SYSTEM' },
    }),
    200,
  );
  assert.deepEqual(choice, { mode: 'SYSTEM', revision: '2' });
  const deletion = { expectedRevision: '2', expectedPreferenceRevision: '2', confirmed: true };
  const deleteHeaders = { 'idempotency-key': randomUUID() };
  await result(
    await request('DELETE', path, other, deletion, deleteHeaders),
    404,
    'RESOURCE_UNAVAILABLE',
  );
  assert.deepEqual(
    await result(await request('DELETE', path, owner, deletion, deleteHeaders), 200),
    choice,
  );
  assert.deepEqual(
    await result(await request('DELETE', path, owner, deletion, deleteHeaders), 200),
    choice,
  );
  await result(await request('POST', '', owner, create, headers), 404, 'RESOURCE_UNAVAILABLE');
  assert.deepEqual((await result(await request('GET', '', owner), 200)).themes, []);
  assert.deepEqual(await clock(), before);
  const limited = createThemeHttpBoundary({
    pool,
    csrf,
    limiter,
    origin,
    fingerprinter,
    readPolicy: { name: 'theme-http-fixture-limit', limit: 1, windowSeconds: 3600 },
    writePolicy: { name: 'theme-http-fixture-limit-write', limit: 1, windowSeconds: 3600 },
    maxBodyBytes: 4096,
    bodyBudgetMs: 3000,
  });
  const read = () => limited(new Request(base, { headers: { cookie: owner.cookie } }));
  await result(await read(), 200);
  const denied = await read();
  assert.ok(Number(denied.headers.get('retry-after')) > 0);
  await result(denied, 429, 'RATE_LIMIT');
  await database.execute('DELETE FROM session WHERE id = ?', [owner.sessionId]);
  await result(await request('GET', '', owner), 401, 'AUTHENTICATION_REQUIRED');
  console.info('THEME_HTTP_REAL_SESSION_REPLAY_RATE_PASS');
} finally {
  await database.end();
}
