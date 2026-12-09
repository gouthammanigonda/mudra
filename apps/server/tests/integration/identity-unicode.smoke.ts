import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';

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
};
const database = createPool(options);
const locks = createLockPool(options);
const origin = 'https://mudra.example.invalid';
const mails: { to: string; text: string }[] = [];
const identity = createIdentityComposition({
  database,
  locks,
  origin,
  secret: randomBytes(32).toString('hex'),
  gateKey: randomBytes(32),
  rateKey: randomBytes(32),
  csrfKey: randomBytes(32),
  reservationMs: 5000,
  google: {
    clientId: 'synthetic-unicode.apps.googleusercontent.com',
    clientSecret: 'synthetic-only',
  },
  transport: async (mail) => {
    mails.push({ to: mail.to, text: mail.text });
    return 'accepted';
  },
});
const server = createApp(async () => {}, identity.router).listen(0, '127.0.0.1');
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');

try {
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = 'http://127.0.0.1:' + address.port;
  const post = (path: string, body: object, cookie = '', proof = 'bootstrap', method = 'POST') =>
    fetch(base + path, {
      method,
      headers: {
        origin,
        'content-type': 'application/json',
        'x-mudra-csrf': proof,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    });
  const read = async (cookie: string) => {
    const response = await fetch(base + '/api/auth/get-session', {
      headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
    });
    assert.equal(response.status, 200);
    return (await response.json()).data;
  };
  const observations: { case: string; status: number }[] = [];
  const original = 'Synthetic-unicode-original-123';
  const maxName = '😀'.repeat(120);
  for (const [label, password, name] of [
    ['ascii-min', 'a'.repeat(12), 'ASCII'],
    ['bmp-max', 'é'.repeat(128), 'é'.repeat(120)],
    ['nonbmp-min', '😀'.repeat(12), maxName],
    ['nonbmp-64', '😀'.repeat(64), 'Non-BMP'],
    ['nonbmp-65', '😀'.repeat(65), 'Non-BMP'],
    ['nonbmp-max', '😀'.repeat(128), 'Non-BMP'],
    ['mixed-max', 'a'.repeat(63) + 'é'.repeat(32) + '😀'.repeat(33), 'Mixed'],
    ['nonbmp-over-max', '😀'.repeat(129), 'Non-BMP'],
    ['nonbmp-under-min', '😀'.repeat(6), 'Non-BMP'],
  ] as const) {
    const email = 'unicode-' + label + '@example.invalid';
    const result = await post('/api/auth/sign-up/email', { email, name, password });
    observations.push({ case: 'signup-' + label, status: result.status });
    const invalid = ['nonbmp-over-max', 'nonbmp-under-min'].includes(label);
    assert.equal(result.status, invalid ? 400 : 200, label);
    const [rows] = await database.execute<RowDataPacket[]>(
      'SELECT name FROM `user` WHERE email=?',
      [email],
    );
    if (result.status === 200) {
      assert.ok(!['nonbmp-over-max', 'nonbmp-under-min'].includes(label));
      assert.equal(rows.length, 1);
      assert.equal(rows[0]?.name, name);
      const login = await post('/api/auth/sign-in/email', { email, password });
      observations.push({ case: 'login-' + label, status: login.status });
      assert.equal(login.status, 200);
      assert.equal((await read(cookieFrom(login))).user.name, name);
    } else {
      // Invalid passwords must not create a user or issue a session cookie.
      assert.equal(result.status, 400);
      assert.equal(rows.length, 0);
      assert.equal(result.headers.getSetCookie().length, 0);
      assert.ok(label !== 'ascii-min');
    }
  }

  const email = 'unicode-change-reset@example.invalid';
  const signup = await post('/api/auth/sign-up/email', {
    email,
    name: 'Fixture',
    password: original,
  });
  assert.equal(signup.status, 200);
  let cookie = cookieFrom(signup);
  const tokenFor = async (path: string) => {
    for (let i = 0; i < 250; i++) {
      const mail = mails.find((value) => value.to === email && value.text.includes(path));
      if (mail) {
        const url = new URL(mail.text.split('\n\n')[1]!);
        const token = new URLSearchParams(url.hash.slice(1)).get('token');
        assert.ok(token);
        return token;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('Synthetic message not delivered');
  };
  const verification = await tokenFor('/verify-email');
  assert.equal((await post('/api/auth/verification/confirm', { token: verification })).status, 200);
  const active = await read(cookie);
  assert.equal(active.user.emailVerified, true);
  const patch = await post('/api/v1/me', { name: maxName }, cookie, active.csrfToken, 'PATCH');
  assert.equal(patch.status, 200);
  assert.equal((await patch.json()).data.name, maxName);
  assert.equal((await read(cookie)).user.name, maxName);
  const next = '😀'.repeat(65);
  const tooLong = '😀'.repeat(129);
  const rejectChange = await post(
    '/api/auth/change-password',
    { currentPassword: original, newPassword: tooLong },
    cookie,
    active.csrfToken,
  );
  assert.equal(rejectChange.status, 400);
  assert.equal((await read(cookie)).csrfToken, active.csrfToken);
  const changed = await post(
    '/api/auth/change-password',
    { currentPassword: original, newPassword: next },
    cookie,
    active.csrfToken,
  );
  observations.push({ case: 'change-nonbmp-65', status: changed.status });
  assert.equal(changed.status, 200);
  assert.equal(await read(cookie), null);
  cookie = cookieFrom(changed);
  assert.equal((await read(cookie)).user.email, email);
  assert.equal((await post('/api/auth/sign-in/email', { email, password: original })).status, 401);
  const login = await post('/api/auth/sign-in/email', { email, password: next });
  observations.push({ case: 'login-after-change', status: login.status });
  assert.equal(login.status, 200);
  const secondCookie = cookieFrom(login);
  // Eight signup deliveries may still hold their minimum five-second reservation.
  // Allow those test reservations to expire before exercising recovery admission.
  await new Promise((resolve) => setTimeout(resolve, 5500));
  assert.equal((await post('/api/auth/recovery/request', { email })).status, 202);
  const resetToken = await tokenFor('/reset-password');
  const resetPassword = '😀'.repeat(128);
  // Invalid inputs must not consume the recovery link or revoke active sessions.
  assert.equal(
    (
      await post('/api/auth/recovery/confirm', {
        token: resetToken,
        newPassword: tooLong,
      })
    ).status,
    400,
  );
  assert.ok(await read(cookie));
  assert.ok(await read(secondCookie));
  const reset = await post('/api/auth/recovery/confirm', {
    token: resetToken,
    newPassword: resetPassword,
  });
  observations.push({ case: 'reset-nonbmp-max', status: reset.status });
  assert.equal(reset.status, 200);
  assert.equal(await read(cookie), null);
  assert.equal(await read(secondCookie), null);
  assert.equal(
    (
      await post('/api/auth/recovery/confirm', {
        token: resetToken,
        newPassword: resetPassword,
      })
    ).status,
    422,
  );
  assert.equal((await post('/api/auth/sign-in/email', { email, password: next })).status, 401);
  const after = await post('/api/auth/sign-in/email', { email, password: resetPassword });
  observations.push({ case: 'login-after-reset', status: after.status });
  assert.equal(after.status, 200);
  cookie = cookieFrom(after);
  const finalSession = await read(cookie);
  assert.equal(finalSession.user.name, maxName);
  // Equal-length inputs with a different suffix must not verify as the same password.
  const differentSuffix = '😀'.repeat(127) + '😁';
  assert.equal(
    (await post('/api/auth/sign-in/email', { email, password: differentSuffix })).status,
    401,
  );
  const proof = finalSession.csrfToken as string;
  const badLink = await post(
    '/api/auth/google/link/start',
    { currentPassword: differentSuffix },
    cookie,
    proof,
  );
  assert.equal(badLink.status, 401);
  assert.equal(badLink.headers.getSetCookie().length, 0);
  const link = await post(
    '/api/auth/google/link/start',
    { currentPassword: resetPassword },
    cookie,
    proof,
  );
  observations.push({ case: 'google-link-password-proof-max', status: link.status });
  assert.equal(link.status, 200);
  const authorizationUrl = new URL((await link.json()).data.authorizationUrl);
  assert.equal(authorizationUrl.origin, 'https://accounts.google.com');
  const state = authorizationUrl.searchParams.get('state');
  assert.ok(state);
  // Cancel the synthetic flow; do not contact Google or attach a credential.
  const cancel = await fetch(
    base +
      '/api/auth/callback/google?' +
      new URLSearchParams({
        state,
        error: 'access_denied',
      }),
    {
      redirect: 'manual',
      headers: { cookie: cookie + '; ' + cookieFrom(link) },
    },
  );
  assert.equal(cancel.status, 303);
  assert.equal(cancel.headers.get('location'), origin + '/settings/profile?google=failed');
  assert.equal((await read(cookie)).csrfToken, proof);
  assert.equal(
    (await post('/api/auth/reset-password', { token: resetToken, newPassword: resetPassword }))
      .status,
    404,
  );
  console.log('UNICODE_CONTRACT_VERIFIED', JSON.stringify(observations));
  assert.equal(await identity.stopAndDrain(20000), true);
} finally {
  await identity.stopAndDrain(20000);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
