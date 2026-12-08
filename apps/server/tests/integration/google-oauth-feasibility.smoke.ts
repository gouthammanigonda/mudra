import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { betterAuth } from 'better-auth';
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
const clientId = 'synthetic-probe.apps.googleusercontent.com';

// Probe only. No real Google credentials, provider requests or public routes.
const auth = betterAuth({
  database,
  baseURL: origin,
  basePath: '/api/auth',
  secret: randomBytes(32).toString('hex'),
  trustedOrigins: [origin],
  logger: { disabled: true },
  account: {
    accountLinking: { enabled: false, disableImplicitLinking: true },
  },
  socialProviders: {
    google: {
      clientId,
      clientSecret: 'synthetic-probe-only',
      redirectURI: callback,
      disableIdTokenSignIn: true,
    },
  },
  session: { expiresIn: 604800, disableSessionRefresh: true, cookieCache: { enabled: false } },
  advanced: { useSecureCookies: true },
});

function start(body: object) {
  return auth.handler(
    new Request(origin + '/api/auth/sign-in/social', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

async function counts() {
  const [rows] = await database.query<RowDataPacket[]>(
    'SELECT (SELECT COUNT(*) FROM `user`) AS users, ' +
      '(SELECT COUNT(*) FROM account) AS accounts, ' +
      '(SELECT COUNT(*) FROM session) AS sessions',
  );
  return rows[0];
}

// No network calls may be made in this stage. A forged callback must stop before exchange.
const originalFetch = globalThis.fetch;
let outboundRequests = 0;
globalThis.fetch = async () => {
  outboundRequests++;
  throw new Error('Unexpected outbound request in isolated probe');
};

try {
  const before = await counts();
  const response = await start({
    provider: 'google',
    callbackURL: origin + '/dashboard',
    disableRedirect: true,
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  const authorize = new URL(result.url);
  assert.equal(authorize.origin, 'https://accounts.google.com');
  assert.equal(authorize.searchParams.get('client_id'), clientId);
  assert.equal(authorize.searchParams.get('redirect_uri'), callback);
  assert.equal(authorize.searchParams.get('response_type'), 'code');
  const state = authorize.searchParams.get('state');
  assert.ok(state);
  assert.ok(authorize.searchParams.get('code_challenge'));
  assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256');
  const scope = authorize.searchParams.get('scope')?.split(' ') ?? [];
  assert.ok(scope.includes('openid'));
  assert.ok(scope.includes('email'));

  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const forged = new URL(callback);
  forged.searchParams.set('code', 'synthetic-unused-code');
  forged.searchParams.set('state', randomBytes(24).toString('hex'));
  const rejection = await auth.handler(new Request(forged, { headers: { cookie } }));
  assert.notEqual(rejection.status, 200);
  assert.ok(!rejection.headers.getSetCookie().some((value) => value.includes('session_token=')));
  assert.equal(outboundRequests, 0);
  assert.deepEqual(await counts(), before);

  const directToken = await start({
    provider: 'google',
    idToken: { token: 'synthetic-invalid-token' },
  });
  assert.ok(directToken.status >= 400);
  assert.equal(outboundRequests, 0);
  assert.deepEqual(await counts(), before);

  console.log(
    'Google OAuth probe: fixed callback, state, PKCE, invalid state and direct token denial',
  );
  console.log(
    'Google OAuth probe: nonce on authorization URL',
    authorize.searchParams.has('nonce'),
  );
} finally {
  globalThis.fetch = originalFetch;
  await database.end();
}
