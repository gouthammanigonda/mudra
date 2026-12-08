import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { once } from 'node:events';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { createApp } from '../../src/app/createApp.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';
import { loadConfig } from '../../src/app/config.js';
import type { RecoveryMail } from '../../src/domains/identity/recovery-delivery.js';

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
const gateKey = randomBytes(32);
const mails: RecoveryMail[] = [];

// Re-run the existing proof through the application identity configuration.
const auth = createIdentity({
  database,
  origin,
  secret,
  google: { clientId, clientSecret: 'synthetic-claims-only' },
});
const identity = createIdentityComposition({
  database,
  locks,
  origin,
  secret,
  gateKey,
  rateKey: randomBytes(32),
  csrfKey: randomBytes(32),
  transport: async (mail) => {
    mails.push(mail);
    return 'accepted';
  },
  google: { clientId, clientSecret: 'synthetic-claims-only' },
});
const server = createApp(async () => {}, identity.router).listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert.ok(address && typeof address !== 'string');
const local = 'http://127.0.0.1:' + address.port;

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

const startHeaders = { origin, 'content-type': 'application/json', 'x-mudra-csrf': 'bootstrap' };
const failure = origin + '/sign-in?error=google_sign_in_failed';

async function begin() {
  const started = await originalFetch(local + '/api/auth/google/start', {
    method: 'POST',
    headers: startHeaders,
    body: '{}',
  });
  assert.equal(started.status, 200);
  assert.equal(started.headers.get('cache-control'), 'private, no-store');
  const output = await started.json();
  assert.deepEqual(Object.keys(output.data), ['authorizationUrl']);
  const authorization = new URL(output.data.authorizationUrl);
  const state = authorization.searchParams.get('state');
  const challenge = authorization.searchParams.get('code_challenge');
  assert.ok(state && challenge);
  const stateCookies = started.headers.getSetCookie();
  assert.equal(stateCookies.length, 1);
  assert.match(stateCookies[0]!, /^__Secure-better-auth[.]state=/);
  const cookies = stateCookies[0]!.split(';')[0]!;
  return { state, challenge, cookies };
}

function callbackRequest(params: URLSearchParams, cookie?: string) {
  return originalFetch(local + '/api/auth/callback/google?' + params, {
    redirect: 'manual',
    ...(cookie ? { headers: { cookie } } : {}),
  });
}

async function complete(token: string, repeatConcurrently = false) {
  const { state, challenge, cookies } = await begin();
  const code = randomBytes(24).toString('hex');
  const params = new URLSearchParams({ code, state, authuser: '0', scope: 'openid email profile' });
  exchange = { code, challenge, token };
  const before = exchangeCount;
  const attempts = await Promise.all([
    callbackRequest(params, cookies),
    ...(repeatConcurrently ? [callbackRequest(params, cookies)] : []),
  ]);
  assert.equal(exchangeCount, before + 1);
  assert.equal(exchange, undefined);
  for (const response of attempts) {
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.ok(
      [failure, origin + '/dashboard', origin + '/verify-email'].includes(
        response.headers.get('location') ?? '',
      ),
    );
  }
  const successes = attempts.filter((response) => response.headers.get('location') !== failure);
  if (repeatConcurrently) assert.equal(successes.length, 1);
  const response = successes[0] ?? attempts[0]!;
  const location = response.headers.get('location');
  const sessionCookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith('__Secure-better-auth.session_token='));
  assert.equal(Boolean(sessionCookie), location !== failure);
  return {
    authenticated: Boolean(sessionCookie),
    sessionCookie: sessionCookie?.split(';')[0],
    location,
    params,
    cookies,
  };
}

try {
  const rawSignIn = await originalFetch(local + '/api/auth/sign-in/social', { method: 'POST' });
  assert.equal(rawSignIn.status, 404);
  const rawLink = await originalFetch(local + '/api/auth/link-social', { method: 'POST' });
  assert.equal(rawLink.status, 404);
  const startGet = await originalFetch(local + '/api/auth/google/start');
  assert.equal(startGet.status, 405);
  const startWithBody = await originalFetch(local + '/api/auth/google/start', {
    method: 'POST',
    headers: startHeaders,
    body: JSON.stringify({ returnTo: '/anywhere' }),
  });
  assert.equal(startWithBody.status, 400);
  const startWithoutBootstrap = await originalFetch(local + '/api/auth/google/start', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(startWithoutBootstrap.status, 403);
  const startWrongOrigin = await originalFetch(local + '/api/auth/google/start', {
    method: 'POST',
    headers: { ...startHeaders, origin: 'https://other.example.invalid' },
    body: '{}',
  });
  assert.equal(startWrongOrigin.status, 403);
  const cancelled = await begin();
  const cancel = new URLSearchParams({ error: 'access_denied', state: cancelled.state });
  assert.equal((await callbackRequest(cancel, cancelled.cookies)).headers.get('location'), failure);
  const noCookie = await callbackRequest(
    new URLSearchParams({ code: 'synthetic', state: cancelled.state }),
  );
  assert.equal(noCookie.headers.get('location'), failure);
  const duplicated = new URLSearchParams({ code: 'synthetic', state: cancelled.state });
  duplicated.append('state', cancelled.state);
  assert.equal(
    (await callbackRequest(duplicated, cancelled.cookies)).headers.get('location'),
    failure,
  );
  assert.equal(exchangeCount, 0);

  const email = 'google-claims-valid@example.invalid';
  const subject = 'synthetic-google-stable-subject';
  const first = await complete(idToken(subject, email, { hd: 'example.invalid' }), true);
  assert.equal(first.location, origin + '/dashboard');
  assert.ok(first.sessionCookie);
  const startWhileSignedIn = await originalFetch(local + '/api/auth/google/start', {
    method: 'POST',
    headers: { ...startHeaders, cookie: first.sessionCookie },
    body: '{}',
  });
  assert.equal(startWhileSignedIn.status, 403);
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
  const replay = await callbackRequest(first.params, first.cookies);
  assert.equal(replay.headers.get('location'), failure);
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
  assert.equal(restricted.location, origin + '/verify-email');
  const restrictedRows = await accountRows(externalEmail);
  assert.equal(restrictedRows.length, 1);
  assert.equal(restrictedRows[0]?.accountId, externalSubject);
  assert.equal(Boolean(restrictedRows[0]?.emailVerified), false);
  const externalAgain = await complete(externalToken);
  assert.equal(externalAgain.authenticated, true);
  assert.deepEqual(await accountRows(externalEmail), restrictedRows);
  const newHostedClaim = await complete(
    idToken(externalSubject, externalEmail, { hd: 'example.invalid' }),
  );
  assert.equal(newHostedClaim.location, origin + '/verify-email');
  assert.deepEqual(await accountRows(externalEmail), restrictedRows);

  for (let wait = 0; wait < 200 && mails.length === 0; wait++)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(
    mails.map((mail) => mail.to),
    [externalEmail],
  );
  const link = mails[0]?.text.split('\n\n')[1];
  assert.ok(link);
  const verification = new URLSearchParams(new URL(link).hash.slice(1)).get('token');
  assert.ok(verification);
  const confirm = () =>
    originalFetch(local + '/api/auth/verification/confirm', {
      method: 'POST',
      headers: startHeaders,
      body: JSON.stringify({ token: verification }),
    });
  assert.equal((await confirm()).status, 200);
  assert.equal((await confirm()).status, 422);
  assert.equal(Boolean((await accountRows(externalEmail))[0]?.emailVerified), true);
  const verifiedAgain = await complete(externalToken);
  assert.equal(verifiedAgain.authenticated, true);
  assert.equal(verifiedAgain.location, origin + '/dashboard');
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
    { name: 'missing-expiry', claims: { exp: undefined }, wrongSignature: false },
    { name: 'wrong-authorized-party', claims: { azp: 'other-client' }, wrongSignature: false },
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
  console.log(
    'Google HTTP: strict start, fixed redirects, concurrent replay and stable account passed',
  );
  // The repeated starts reach the same durable peer quota even across a window rollover.
  let rateLimited = false;
  for (let attempt = 0; attempt < 61; attempt++) {
    const response = await originalFetch(local + '/api/auth/google/start', {
      method: 'POST',
      headers: startHeaders,
      body: '{}',
    });
    if (response.status === 429) {
      assert.ok(Number(response.headers.get('retry-after')) > 0);
      rateLimited = true;
      break;
    }
    assert.equal(response.status, 200);
  }
  assert.equal(rateLimited, true);
} finally {
  globalThis.fetch = originalFetch;
  // Initial mail keeps its full production reservation even after the synthetic send finishes.
  const drained = await identity.stopAndDrain(15000);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await new Promise<void>((resolve, reject) =>
    locks.end((error) => (error ? reject(error) : resolve())),
  );
  await database.end();
  assert.equal(drained, true, 'Identity stopped within the recovery reservation budget');
}
