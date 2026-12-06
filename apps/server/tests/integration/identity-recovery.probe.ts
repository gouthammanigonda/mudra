import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { createPool } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createRateLimiter } from '../../src/domains/identity/rate-limit.js';
import { createRecoveryAdmission } from '../../src/domains/identity/recovery-admission.js';

const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_NAME, 'mudra_test');
const database = createPool({
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  timezone: 'Z',
});
const origin = 'https://mudra.example.invalid';
const email = 'recovery-probe@example.invalid';
const password = 'Synthetic-only-passphrase-123';
const replacement = 'Synthetic-only-passphrase-456';
const verification: string[] = [];
const resets: string[] = [];

// Disposable feasibility probe only: never log URLs/tokens or deliver actual email.
const auth = betterAuth({
  database,
  baseURL: origin,
  secret: randomBytes(32).toString('hex'),
  logger: { disabled: true },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 1800,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ token }) => {
      resets.push(token);
    },
  },
  emailVerification: {
    expiresIn: 86400,
    sendOnSignUp: false,
    autoSignInAfterVerification: false,
    sendVerificationEmail: async ({ url }) => {
      verification.push(url);
    },
  },
  session: { expiresIn: 604800, disableSessionRefresh: true, cookieCache: { enabled: false } },
  advanced: { useSecureCookies: true },
});
const post = (path: string, body: object, cookie?: string) =>
  auth.handler(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
const getSession = async (cookie: string) =>
  (await auth.handler(new Request(origin + '/api/auth/get-session', { headers: { cookie } }))).json();
const cookieFrom = (response: Response) =>
  response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
const verify = (url: string) => {
  assert.equal(new URL(url).origin, origin);
  return auth.handler(new Request(url));
};

try {
  const admission = createRecoveryAdmission(createRateLimiter(database, randomBytes(32)));
  for (let i = 0; i < 3; i++) {
    assert.equal((await admission('recovery', '192.0.2.70', email)).allowed, true);
  }
  assert.equal((await admission('recovery', '192.0.2.71', email.toUpperCase())).allowed, false);
  assert.equal((await admission('verification', '192.0.2.71', email)).allowed, true);
  for (let i = 0; i < 20; i++) {
    assert.equal((await admission('recovery', '192.0.2.72', 'synthetic' + i + '@example.invalid')).allowed, true);
  }
  assert.equal((await admission('recovery', '192.0.2.72', 'last@example.invalid')).allowed, false);
  console.log('Recovery admission: normalized address limit, IP limit and policy isolation passed');

  const signup = await post('sign-up/email', { name: 'Synthetic', email, password });
  assert.equal(signup.status, 200);
  const cookie = cookieFrom(signup);
  assert.equal((await getSession(cookie)).user.emailVerified, false);

  for (let i = 0; i < 2; i++) {
    const sent = await post('send-verification-email', { email }, cookie);
    assert.equal(sent.status, 200);
    // Distinct second-level JWT issuance timestamps where the library uses them.
    if (i === 0) await new Promise((resolve) => setTimeout(resolve, 1100));
  }
  assert.equal(verification.length, 2);
  const firstVerification = verification[0]!;
  const secondVerification = verification[1]!;
  const first = await verify(firstVerification);
  const oldVerificationAccepted = (await getSession(cookie))?.user.emailVerified === true;
  const second = await verify(secondVerification);
  assert.equal((await getSession(cookie)).user.emailVerified, true);
  const replayVerification = await verify(secondVerification);
  // 2xx/3xx alone is not definitive for redirects; report status, not a replay-security claim.
  console.log('MUDRA_RECOVERY_PROBE ' + JSON.stringify({
    verificationLinksDistinct: firstVerification !== secondVerification,
    oldVerificationAccepted,
    firstVerificationStatus: first.status,
    secondVerificationStatus: second.status,
    replayVerificationStatus: replayVerification.status,
  }));

  const known = await post('request-password-reset', { email, redirectTo: origin + '/reset-password' });
  const unknown = await post('request-password-reset', {
    email: 'unknown-recovery@example.invalid',
    redirectTo: origin + '/reset-password',
  });
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  const genericBodyMatches = JSON.stringify(await known.json()) === JSON.stringify(await unknown.json());
  assert.equal(resets.length, 1);
  const reissue = await post('request-password-reset', { email, redirectTo: origin + '/reset-password' });
  assert.equal(reissue.status, 200);
  assert.equal(resets.length, 2);
  const oldReset = await post('reset-password', { token: resets[0], newPassword: replacement });
  const newReset = await post('reset-password', { token: resets[1], newPassword: replacement });
  const replay = await post('reset-password', { token: resets[1], newPassword: password });
  const sessionRevoked = (await getSession(cookie)) === null;
  const oldPassword = await post('sign-in/email', { email, password });
  const newPassword = await post('sign-in/email', { email, password: replacement });
  console.log('MUDRA_RECOVERY_PROBE ' + JSON.stringify({
    genericBodyMatches,
    oldResetAccepted: oldReset.ok,
    latestResetAccepted: newReset.ok,
    resetReplayAccepted: replay.ok,
    sessionRevoked,
    resetAutoLogin: newReset.headers.getSetCookie().some((value) => value.includes('session_token=')),
    oldPasswordAccepted: oldPassword.ok,
    newPasswordAccepted: newPassword.ok,
  }));
  // Probe completion is not security acceptance. Reissue/replay failures require remediation.
  assert.ok(oldReset.ok || newReset.ok, 'At least one valid reset must work');
} finally {
  await database.end();
}
