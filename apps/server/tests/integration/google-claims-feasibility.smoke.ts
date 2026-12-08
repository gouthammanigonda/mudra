import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { verifyGoogleIdToken } from 'better-auth/social-providers';
import { z } from 'zod';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';

const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_NAME, 'mudra_test');
const databaseOptions = {
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  timezone: 'Z',
  connectionLimit: 4,
};
const database = createPool(databaseOptions);
const locks = createLockPool(databaseOptions);
const origin = 'https://mudra.example.invalid';
const callback = origin + '/api/auth/callback/google';
const clientId = 'synthetic-claims.apps.googleusercontent.com';
const password = 'Synthetic-only-collision-password-123';
const secret = randomBytes(32).toString('hex');
const bridge = createRecoveryBridge({ database, locks, origin, secret, gateKey: randomBytes(32) });

// Check claims before creating or linking a local account.
const verifiedProfile = z.object({
  sub: z.string().min(1).max(255),
  email: z.email().max(254),
  email_verified: z.literal(true),
  name: z.string().min(1).max(120),
  hd: z.string().min(1).max(253).optional(),
});

// Probe the supported verifier inside the real callback; no production routes.
const auth = betterAuth({
  database,
  baseURL: origin,
  basePath: '/api/auth',
  secret,
  trustedOrigins: [origin],
  logger: { disabled: true },
  emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
  account: {
    accountLinking: { enabled: false, disableImplicitLinking: true },
    updateAccountOnSignIn: false,
    storeAccountCookie: false,
  },
  databaseHooks: {
    account: {
      create: {
        async before(account) {
          if (account.providerId !== 'google') return;
          // GA-04: sign-in does not require any stored provider bearer credentials.
          return {
            data: {
              ...account,
              accessToken: null,
              refreshToken: null,
              idToken: null,
              accessTokenExpiresAt: null,
              refreshTokenExpiresAt: null,
            },
          };
        },
      },
    },
  },
  socialProviders: {
    google: {
      clientId,
      clientSecret: 'synthetic-claims-only',
      redirectURI: callback,
      disableIdTokenSignIn: true,
      accessType: 'online',
      overrideUserInfoOnSignIn: false,
      async getUserInfo(tokens) {
        if (!tokens.idToken) return null;
        const claims = await verifyGoogleIdToken({
          token: tokens.idToken,
          audience: clientId,
        });
        const profile = verifiedProfile.safeParse(claims);
        if (!profile.success) return null;
        const { sub, email, name, hd } = profile.data;
        // A returning provider subject may not silently rebind the local mailbox.
        const [owners] = await database.execute<RowDataPacket[]>(
          "SELECT u.email FROM account a JOIN `user` u ON u.id=a.userId WHERE a.providerId='google' AND a.accountId=?",
          [sub],
        );
        if (owners.length > 1 || (owners.length === 1 && owners[0]?.email !== email.toLowerCase()))
          return null;
        // GA-02: Google may not own the mailbox domain.
        const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
        const authoritative = domain === 'gmail.com' || hd?.toLowerCase() === domain;
        return {
          user: { id: sub, email, name, emailVerified: authoritative },
          data: profile.data,
        };
      },
    },
  },
  session: { expiresIn: 604800, disableSessionRefresh: true, cookieCache: { enabled: false } },
  advanced: { useSecureCookies: true },
});
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const wrongKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
const jwk = {
  ...publicKey.export({ format: 'jwk' }),
  kid: 'fixture-key',
  alg: 'RS256',
  use: 'sig',
};
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

function idToken(subject: string, email: string, overrides: object, wrongSignature = false) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'https://accounts.google.com',
    aud: clientId,
    sub: subject,
    email,
    email_verified: true,
    name: 'Synthetic provider identity',
    iat: now,
    exp: now + 300,
    ...overrides,
  };
  const input = encode({ alg: 'RS256', kid: jwk.kid }) + '.' + encode(claims);
  const signature = sign('RSA-SHA256', Buffer.from(input), wrongSignature ? wrongKey : privateKey);
  return input + '.' + signature.toString('base64url');
}

function post(path: string, body: object) {
  return auth.handler(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

async function accountRows(email: string) {
  const [rows] = await database.execute<RowDataPacket[]>(
    'SELECT u.id, u.name, u.emailVerified, a.providerId, a.accountId, ' +
      'a.accessToken, a.refreshToken, a.idToken, a.accessTokenExpiresAt, a.refreshTokenExpiresAt ' +
      'FROM `user` u LEFT JOIN account a ON u.id=a.userId WHERE u.email=?',
    [email],
  );
  return rows;
}

let exchange: { code: string; challenge: string; token: string } | undefined;
let exchangeCount = 0;
const originalFetch = globalThis.fetch;
// Allow only the synthetic token and key endpoints; never reach the real provider.
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  if (request.url === 'https://www.googleapis.com/oauth2/v3/certs') {
    return Response.json({ keys: [jwk] });
  }
  if (request.url !== 'https://oauth2.googleapis.com/token' || !exchange) {
    throw new Error('Unexpected synthetic provider request');
  }
  const form = new URLSearchParams(await request.text());
  assert.equal(request.method, 'POST');
  assert.equal(form.get('code'), exchange.code);
  assert.equal(form.get('redirect_uri'), callback);
  const verifier = form.get('code_verifier');
  assert.ok(verifier);
  assert.equal(createHash('sha256').update(verifier).digest('base64url'), exchange.challenge);
  const token = exchange.token;
  exchange = undefined;
  exchangeCount++;
  return Response.json({
    id_token: token,
    access_token: 'synthetic-access-only',
    refresh_token: 'synthetic-refresh-only',
    token_type: 'Bearer',
    expires_in: 300,
    scope: 'openid email profile',
  });
};

async function complete(token: string) {
  const started = await post('sign-in/social', {
    provider: 'google',
    callbackURL: origin + '/dashboard',
    disableRedirect: true,
  });
  assert.equal(started.status, 200);
  const authorization = new URL((await started.json()).url);
  const state = authorization.searchParams.get('state');
  const challenge = authorization.searchParams.get('code_challenge');
  assert.ok(state && challenge);
  const code = randomBytes(24).toString('hex');
  const cookies = started.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const url = new URL(callback);
  url.searchParams.set('code', code);
  url.searchParams.set('state', state);
  exchange = { code, challenge, token };
  const before = exchangeCount;
  const response = await auth.handler(new Request(url, { headers: { cookie: cookies } }));
  assert.equal(exchangeCount, before + 1);
  assert.equal(exchange, undefined);
  const sessionCookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith('__Secure-better-auth.session_token='));
  return {
    authenticated: Boolean(sessionCookie?.split(';')[0]?.split('=')[1]),
    sessionCookie: sessionCookie?.split(';')[0],
    url,
    cookies,
  };
}

try {
  const email = 'google-claims-valid@example.invalid';
  const subject = 'synthetic-google-stable-subject';
  const first = await complete(idToken(subject, email, { hd: 'example.invalid' }));
  assert.equal(first.authenticated, true);
  const initialRows = await accountRows(email);
  assert.equal(initialRows.length, 1);
  assert.equal(initialRows[0]?.accountId, subject);
  assert.equal(initialRows[0]?.providerId, 'google');
  assert.equal(Boolean(initialRows[0]?.emailVerified), true);
  const tokenFields = [
    'accessToken',
    'refreshToken',
    'idToken',
    'accessTokenExpiresAt',
    'refreshTokenExpiresAt',
  ];
  for (const field of tokenFields) assert.equal(initialRows[0]?.[field], null);
  const again = await complete(
    idToken(subject, email, { hd: 'example.invalid', name: 'Different provider name' }),
  );
  assert.equal(again.authenticated, true);
  assert.deepEqual(await accountRows(email), initialRows);
  const changedEmail = 'google-claims-changed-email@example.invalid';
  const changed = await complete(idToken(subject, changedEmail, { hd: 'example.invalid' }));
  assert.equal(changed.authenticated, false);
  assert.deepEqual(await accountRows(changedEmail), []);
  assert.deepEqual(await accountRows(email), initialRows);
  console.log('Google retention probe: no persisted provider tokens; email and name preserved');

  const beforeReplay = exchangeCount;
  const replay = await auth.handler(new Request(first.url, { headers: { cookie: first.cookies } }));
  assert.ok(!replay.headers.getSetCookie().some((value) => value.includes('session_token=')));
  assert.equal(exchangeCount, beforeReplay);

  const collision = 'google-claims-collision@example.invalid';
  const signup = await post('sign-up/email', { email: collision, name: 'Synthetic', password });
  assert.equal(signup.status, 200);
  await database.execute('UPDATE `user` SET emailVerified=1 WHERE email=?', [collision]);
  const originalAccount = await accountRows(collision);
  const collisionToken = idToken('synthetic-collision-subject', collision, {
    hd: 'example.invalid',
  });
  const collisionAttempt = await complete(collisionToken);
  assert.equal(collisionAttempt.authenticated, false);
  assert.deepEqual(await accountRows(collision), originalAccount);

  // A third-party mailbox remains restricted until Mudra verifies ownership.
  const externalEmail = 'google-claims-external@example.invalid';
  const externalSubject = 'synthetic-google-external-subject';
  const externalToken = idToken(externalSubject, externalEmail, {});
  const restricted = await complete(externalToken);
  assert.equal(restricted.authenticated, true);
  assert.ok(restricted.sessionCookie);
  const restrictedRows = await accountRows(externalEmail);
  assert.equal(restrictedRows.length, 1);
  assert.equal(restrictedRows[0]?.accountId, externalSubject);
  assert.equal(Boolean(restrictedRows[0]?.emailVerified), false);
  const externalAgain = await complete(externalToken);
  assert.equal(externalAgain.authenticated, true);
  assert.deepEqual(await accountRows(externalEmail), restrictedRows);

  const userId = restrictedRows[0]?.id as string;
  const verification = await bridge.issue(userId, 'VERIFY_EMAIL', restricted.sessionCookie);
  assert.ok(verification);
  assert.equal(await bridge.verify(userId, verification), true);
  assert.equal(await bridge.verify(userId, verification), false);
  assert.equal(Boolean((await accountRows(externalEmail))[0]?.emailVerified), true);
  const verifiedAgain = await complete(externalToken);
  assert.equal(verifiedAgain.authenticated, true);
  assert.equal(Boolean((await accountRows(externalEmail))[0]?.emailVerified), true);

  const mismatchEmail = 'google-claims-domain-mismatch@example.invalid';
  const mismatchToken = idToken('synthetic-mismatch-subject', mismatchEmail, {
    hd: 'different.example.invalid',
  });
  const mismatch = await complete(mismatchToken);
  assert.equal(mismatch.authenticated, true);
  assert.equal(Boolean((await accountRows(mismatchEmail))[0]?.emailVerified), false);
  console.log(
    'Google mailbox probe: restricted login, gated verification, replay and domain match',
  );

  // Measure every negative claim independently; any accepted identity blocks the probe.
  const cases = [
    { name: 'unverified-email', claims: { email_verified: false }, wrongSignature: false },
    { name: 'missing-subject', claims: { sub: '' }, wrongSignature: false },
    { name: 'malformed-email', claims: { email: 'not-an-address' }, wrongSignature: false },
    {
      name: 'wrong-issuer',
      claims: { iss: 'https://issuer.example.invalid' },
      wrongSignature: false,
    },
    { name: 'wrong-audience', claims: { aud: 'wrong-client' }, wrongSignature: false },
    { name: 'expired-token', claims: { exp: 1 }, wrongSignature: false },
    { name: 'wrong-signature', claims: {}, wrongSignature: true },
  ];
  const failures: string[] = [];
  for (const test of cases) {
    const email = 'google-claims-' + test.name + '@example.invalid';
    const token = idToken('synthetic-' + test.name, email, test.claims, test.wrongSignature);
    const result = await complete(token);
    const rows = await accountRows(email);
    const rejected = !result.authenticated && rows.length === 0;
    console.log('Google claim probe:', test.name, rejected ? 'rejected' : 'not rejected');
    if (!rejected) failures.push(test.name);
  }
  assert.deepEqual(failures, [], 'Provider claim acceptance requires security review');
  console.log('Google claim probe: stable subject, replay and account collision passed');
} finally {
  globalThis.fetch = originalFetch;
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
}
