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
    ['nonbmp-over-max', '😀'.repeat(129), 'Non-BMP'],
    ['nonbmp-under-min', '😀'.repeat(6), 'Non-BMP'],
  ] as const) {
    const email = 'unicode-' + label + '@example.invalid';
    const result = await post('/api/auth/sign-up/email', { email, name, password });
    observations.push({ case: 'signup-' + label, status: result.status });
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
      // Characterization only: do not choose a new password policy before reviewing real behavior.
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
  const changed = await post(
    '/api/auth/change-password',
    { currentPassword: original, newPassword: next },
    cookie,
    active.csrfToken,
  );
  observations.push({ case: 'change-nonbmp-65', status: changed.status });
  let current = original;
  if (changed.status === 200) {
    assert.equal(await read(cookie), null);
    cookie = cookieFrom(changed);
    current = next;
  } else {
    assert.ok([400, 403, 503].includes(changed.status));
    assert.equal(changed.headers.getSetCookie().length, 0);
  }
  const login = await post('/api/auth/sign-in/email', { email, password: current });
  observations.push({ case: 'login-after-change', status: login.status });
  assert.equal(login.status, 200);
  cookie = cookieFrom(login);
  assert.equal((await post('/api/auth/recovery/request', { email })).status, 202);
  const resetToken = await tokenFor('/reset-password');
  const resetPassword = '😀'.repeat(128);
  const reset = await post('/api/auth/recovery/confirm', {
    token: resetToken,
    newPassword: resetPassword,
  });
  observations.push({ case: 'reset-nonbmp-max', status: reset.status });
  if (reset.status === 200) {
    assert.equal(await read(cookie), null);
    current = resetPassword;
  } else {
    assert.ok([400, 422, 503].includes(reset.status));
  }
  const after = await post('/api/auth/sign-in/email', { email, password: current });
  observations.push({ case: 'login-after-reset', status: after.status });
  assert.equal(after.status, 200);
  assert.equal((await read(cookieFrom(after))).user.name, maxName);
  console.log('UNICODE_CONTRACT_OBSERVATIONS', JSON.stringify(observations));
  assert.equal(await identity.stopAndDrain(20000), true);
} finally {
  await identity.stopAndDrain(20000);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
