import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { verifyGoogleIdToken } from 'better-auth/social-providers';
import { z } from 'zod';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';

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
  connectionLimit: 4,
});
const origin = 'https://mudra.example.invalid';
const callback = origin + '/api/auth/callback/google';
const clientId = 'synthetic-claims.apps.googleusercontent.com';
const password = 'Synthetic-only-collision-password-123';

// Check claims before creating or linking a local account.
const verifiedProfile = z.object({
  sub: z.string().min(1).max(255),
  email: z.email().max(254),
  email_verified: z.literal(true),
  name: z.string().min(1).max(120),
});

// Probe the supported verifier inside the real callback; no production routes.
const auth = betterAuth({
  database,
  baseURL: origin,
  basePath: '/api/auth',
  secret: randomBytes(32).toString('hex'),
  trustedOrigins: [origin],
  logger: { disabled: true },
  emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
  account: {
    accountLinking: { enabled: false, disableImplicitLinking: true },
  },
  socialProviders: {
    google: {
      clientId,
      clientSecret: 'synthetic-claims-only',
      redirectURI: callback,
      disableIdTokenSignIn: true,
      async getUserInfo(tokens) {
        if (!tokens.idToken) return null;
        const claims = await verifyGoogleIdToken({
          token: tokens.idToken,
          audience: clientId,
        });
        const profile = verifiedProfile.safeParse(claims);
        if (!profile.success) return null;
        const { sub, email, name } = profile.data;
        return {
          user: { id: sub, email, name, emailVerified: true },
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
    'SELECT u.id, u.emailVerified, a.providerId, a.accountId ' +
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
    url,
    cookies,
  };
}

try {
  const email = 'google-claims-valid@example.invalid';
  const subject = 'synthetic-google-stable-subject';
  const first = await complete(idToken(subject, email, {}));
  assert.equal(first.authenticated, true);
  const initialRows = await accountRows(email);
  assert.equal(initialRows.length, 1);
  assert.equal(initialRows[0]?.accountId, subject);
  assert.equal(initialRows[0]?.providerId, 'google');
  assert.equal(Boolean(initialRows[0]?.emailVerified), true);
  const again = await complete(idToken(subject, email, {}));
  assert.equal(again.authenticated, true);
  assert.deepEqual(await accountRows(email), initialRows);

  const beforeReplay = exchangeCount;
  const replay = await auth.handler(new Request(first.url, { headers: { cookie: first.cookies } }));
  assert.ok(!replay.headers.getSetCookie().some((value) => value.includes('session_token=')));
  assert.equal(exchangeCount, beforeReplay);

  const collision = 'google-claims-collision@example.invalid';
  const signup = await post('sign-up/email', { email: collision, name: 'Synthetic', password });
  assert.equal(signup.status, 200);
  await database.execute('UPDATE `user` SET emailVerified=1 WHERE email=?', [collision]);
  const originalAccount = await accountRows(collision);
  const collisionAttempt = await complete(idToken('synthetic-collision-subject', collision, {}));
  assert.equal(collisionAttempt.authenticated, false);
  assert.deepEqual(await accountRows(collision), originalAccount);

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
  await database.end();
}
