import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { createPool as createLockPool } from 'mysql2';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createCoreHttpBoundary } from '../../src/domains/identity/core-http-boundary.js';
import { createIdentityRouter } from '../../src/domains/identity/http-router.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import { createIdentityTokenGate } from '../../src/domains/identity/token-gate.js';
import {
  createRecoveryDelivery,
  type RecoveryMail,
} from '../../src/domains/identity/recovery-delivery.js';
import { createCoreAdmission } from '../../src/domains/identity/core-admission.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { createRecoveryAdmission } from '../../src/domains/identity/recovery-admission.js';
import { createRecoveryRequest } from '../../src/domains/identity/recovery-request.js';
import { createRecoveryHttpBoundary } from '../../src/domains/identity/recovery-http-boundary.js';
import { createSignupVerification } from '../../src/domains/identity/signup-verification.js';

const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_NAME, 'mudra_test');
const options = {
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  timezone: 'Z',
  connectionLimit: 8,
};
const database = createPool(options);
const locks = createLockPool({ ...options, connectionLimit: 4 });
const origin = 'https://mudra.example.invalid';
const secret = randomBytes(32).toString('hex');
const gateKey = randomBytes(32);
const auth = createIdentity({ database, origin, secret });
const csrf = createAccountCsrf({ database, origin, auth, key: randomBytes(32) });
const bridge = createRecoveryBridge({ database, locks, origin, secret, gateKey });
const gate = createIdentityTokenGate(database, gateKey);
const limiter = createRateLimiter(database, randomBytes(32));
const mails: RecoveryMail[] = [];
const deliver = createRecoveryDelivery({
  origin,
  gate,
  transport: async (mail) => {
    mails.push(mail);
    return 'accepted';
  },
});
const service = createRecoveryRequest({
  database,
  admit: createRecoveryAdmission(limiter),
  bridge,
  deliver,
  csrf,
  reservationMs: 1500,
});
const identity = createCoreHttpBoundary({
  auth,
  origin,
  csrf,
  signupVerification: createSignupVerification({ origin, csrf, service }),
  admit: createCoreAdmission(limiter),
});
const peers: string[] = [];
const recovery = createRecoveryHttpBoundary({
  origin,
  request: service,
  gate,
  bridge,
  limiter,
  verification: { csrf, service },
});
const app = createApp(
  async () => {},
  createIdentityRouter(origin, identity, async (req, ip) => {
    peers.push(ip);
    return recovery(req, ip);
  }),
);
const server = app.listen(0, '127.0.0.1');
async function idle() {
  for (let i = 0; i < 300 && service.pending(); i++)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(service.pending(), 0);
}
const tokenFrom = (mail: RecoveryMail) =>
  new URLSearchParams(new URL(mail.text.split('\n\n')[1]!).hash.slice(1)).get('token');
try {
  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const base = 'http://127.0.0.1:' + addr.port;
  const post = (path: string, body: object, headers: Record<string, string> = {}) =>
    fetch(base + '/api/auth/' + path, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'x-mudra-csrf': 'bootstrap',
        ...headers,
      },
      body: JSON.stringify(body),
    });
  // Node raw requests preserve targets and duplicate headers that fetch normalizes.
  const raw = (path: string, body: Buffer, headers: string[], method = 'POST') =>
    new Promise<{ status: number; body: string; headers: import('node:http').IncomingHttpHeaders }>(
      (resolve, reject) => {
        const req = httpRequest(
          {
            hostname: '127.0.0.1',
            port: addr.port,
            path,
            method,
            headers: [
              'Host',
              '127.0.0.1:' + addr.port,
              'Content-Length',
              String(body.length),
              ...headers,
            ],
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
            res.on('end', () =>
              resolve({
                status: res.statusCode ?? 0,
                body: Buffer.concat(chunks).toString('utf8'),
                headers: res.headers,
              }),
            );
            res.on('error', reject);
          },
        );
        req.on('error', reject);
        req.setTimeout(5000, () => req.destroy(new Error('Synthetic raw HTTP timeout')));
        req.end(body);
      },
    );
  const common = [
    'Origin',
    origin,
    'Content-Type',
    'application/json',
    'X-Mudra-CSRF',
    'bootstrap',
  ];
  const empty = Buffer.from('{}');
  for (const path of [
    '/api/auth/unknown/../recovery/request',
    '/api/auth/%2e%2e/auth/recovery/request',
    '/api/auth/recovery%2frequest',
    '/api/auth/recovery/request/',
    '/api/auth/Recovery/request',
    '/api/auth/request-password-reset',
    '/api/auth/verify-email',
  ]) {
    const denied = await raw(path, empty, common);
    assert.equal(denied.status, 404);
    assert.equal(JSON.parse(denied.body).error.code, 'RESOURCE_UNAVAILABLE');
  }
  const query = await raw('/api/auth/recovery/request?token=synthetic', empty, common);
  assert.equal(query.status, 400);
  assert.ok(!query.body.includes('synthetic'));
  const duplicate = await raw('/api/auth/recovery/request', empty, [
    ...common,
    'X-Mudra-CSRF',
    'bootstrap',
  ]);
  assert.equal(duplicate.status, 400);
  assert.equal(JSON.parse(duplicate.body).error.requestId, duplicate.headers['x-request-id']);
  assert.equal(
    (await raw('/api/auth/recovery/request', empty, [...common, 'Origin', origin])).status,
    400,
  );
  assert.equal(
    (await raw('/api/auth/recovery/request', Buffer.from([0xff, 0xfe]), common)).status,
    400,
  );
  assert.equal(
    (await raw('/api/auth/recovery/request', Buffer.alloc(8193, 120), common)).status,
    413,
  );
  assert.equal(
    (await raw('/api/auth/recovery/request', empty, [...common, 'Content-Encoding', 'gzip']))
      .status,
    415,
  );
  assert.equal(
    (
      await raw('/api/auth/recovery/request', empty, [
        ...common,
        'Authorization',
        ['Bearer', 'synthetic'].join(' '),
      ])
    ).status,
    400,
  );
  assert.equal(
    (await raw('/api/auth/recovery/request', Buffer.alloc(0), common, 'GET')).status,
    405,
  );
  assert.equal(peers.length, 0);
  const email = 'recovery-transport@example.invalid';
  const password = 'Synthetic-only-passphrase-123';
  const signup = await post('sign-up/email', { email, name: 'Synthetic', password });
  assert.equal(signup.status, 200);
  const cookie = signup.headers
    .getSetCookie()
    .map((v) => v.split(';')[0])
    .join('; ');
  const user = (await signup.json()).data.user.id as string;
  await idle();
  assert.equal(mails.length, 1);
  const initial = tokenFrom(mails[0]!);
  assert.ok(initial);
  const session = await fetch(base + '/api/auth/get-session', {
    headers: { cookie, 'If-None-Match': '*', 'x-mudra-csrf': 'bootstrap' },
  });
  assert.equal(session.status, 200);
  assert.equal(session.headers.get('etag'), null);
  const sessionData = (await session.json()).data;
  assert.equal(sessionData.user.id, user);
  const proof = sessionData.csrfToken as string;
  assert.match(proof, /^[A-Za-z0-9_-]{43}$/);
  const resend = await post('verification/request', {}, { cookie, 'x-mudra-csrf': proof });
  assert.equal(resend.status, 202);
  await idle();
  assert.equal(mails.length, 2);
  assert.equal(await gate.resolveCurrentUser('VERIFY_EMAIL', initial), null);
  const latest = tokenFrom(mails[1]!);
  assert.ok(latest);
  const scanner = await fetch(base + '/api/auth/verification/confirm');
  assert.equal(scanner.status, 405);
  assert.equal(await gate.resolveCurrentUser('VERIFY_EMAIL', latest), user);
  assert.equal((await post('verification/confirm', { token: latest })).status, 200);
  const requested = await post(
    'recovery/request',
    { email },
    { 'x-forwarded-for': '192.0.2.250', forwarded: 'for=192.0.2.251' },
  );
  assert.equal(requested.status, 202);
  assert.equal(requested.headers.get('cache-control'), 'private, no-store');
  assert.equal(requested.headers.get('etag'), null);
  assert.deepEqual(await requested.json(), { data: { accepted: true } });
  await idle();
  assert.equal(mails.length, 3);
  const reset = tokenFrom(mails[2]!);
  assert.ok(reset);
  const changed = await post('recovery/confirm', {
    token: reset,
    newPassword: 'Synthetic-only-passphrase-456',
  });
  assert.equal(changed.status, 200);
  assert.equal(changed.headers.has('set-cookie'), false);
  assert.equal(
    (
      await (
        await fetch(base + '/api/auth/get-session', {
          headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
        })
      ).json()
    ).data,
    null,
  );
  assert.ok(peers.length >= 4 && peers.every((ip) => ip === '127.0.0.1'));
  console.log(
    'Recovery Express transport: exact raw paths, duplicate headers, UTF-8/size/encoding, scanner denial, no ETag, trusted peer and four recovery operations passed',
  );
} finally {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await service.stopAndDrain(5000);
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
