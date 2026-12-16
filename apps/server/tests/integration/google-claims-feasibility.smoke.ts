import assert from 'node:assert/strict';
import { createHash, createHmac, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { once } from 'node:events';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import { prepareDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createIdentityCleanup } from '../../src/domains/identity/deletion-cleanup.js';
import { identityDeletionChallengeMigration } from '../../src/infrastructure/database/identity-deletion-migration.js';
import { loadConfig } from '../../src/app/config.js';
import { createDatabase } from '../../src/infrastructure/database/database.js';
import { identityDeletionFenceMigration } from '../../src/infrastructure/database/identity-deletion-fence-migration.js';
import { createPool as createLockPool } from 'mysql2';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { createApp } from '../../src/app/createApp.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';
import { identityFixturePoolOptions } from './identity-fixture-database.js';
import type { RecoveryMail } from '../../src/domains/identity/recovery-delivery.js';

const databaseOptions = identityFixturePoolOptions();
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
let local = 'http://127.0.0.1:' + address.port;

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

let exchange:
  | {
      code: string;
      challenge: string;
      token: string;
      beforeReply?: () => Promise<void>;
    }
  | undefined;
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
  const { token, beforeReply } = exchange;
  exchange = undefined;
  exchangeCount++;
  await beforeReply?.();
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

async function complete(
  token: string,
  repeatConcurrently = false,
  beforeReply?: () => Promise<void>,
) {
  const { state, challenge, cookies } = await begin();
  const code = randomBytes(24).toString('hex');
  const params = new URLSearchParams({ code, state, authuser: '0', scope: 'openid email profile' });
  exchange = { code, challenge, token, ...(beforeReply ? { beforeReply } : {}) };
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

const linkOkay = origin + '/settings/profile?google=linked';
const linkDenied = origin + '/settings/profile?google=failed';
const cookiePair = (cookie: string) => cookie.split(';')[0]!;
const sessionCookie = (response: Response) =>
  response.headers
    .getSetCookie()
    .find((value) => value.startsWith('__Secure-better-auth.session_token='));

async function browserSession(cookie: string) {
  const response = await originalFetch(local + '/api/auth/get-session', {
    headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
  });
  assert.equal(response.status, 200);
  return (await response.json()).data;
}

async function linkAccount(label: string, verified = true) {
  const email = 'google-link-' + label + '@example.invalid';
  const signup = await post('sign-up/email', { email, name: 'Link ' + label, password });
  assert.equal(signup.status, 200);
  const cookie = cookiePair(sessionCookie(signup)!);
  if (verified) await database.execute('UPDATE `user` SET emailVerified=1 WHERE email=?', [email]);
  const account = await browserSession(cookie);
  assert.ok(account);
  return { cookie, email, id: account.user.id as string };
}

async function linkStart(cookie: string, body: object = { currentPassword: password }) {
  const session = await browserSession(cookie);
  assert.ok(session);
  return originalFetch(local + '/api/auth/google/link/start', {
    method: 'POST',
    headers: { ...startHeaders, cookie, 'x-mudra-csrf': session.csrfToken },
    body: JSON.stringify(body),
  });
}

async function pendingLink(cookie: string) {
  const response = await linkStart(cookie);
  assert.equal(response.status, 200, 'Explicit linking must use the server-only password API');
  const stateCookie = response.headers.getSetCookie();
  assert.equal(stateCookie.length, 1);
  assert.match(stateCookie[0]!, /^__Secure-better-auth[.]link_state=/);
  const body = await response.json();
  assert.deepEqual(Object.keys(body.data), ['authorizationUrl']);
  const url = new URL(body.data.authorizationUrl);
  const state = url.searchParams.get('state');
  const challenge = url.searchParams.get('code_challenge');
  assert.ok(state && challenge);
  const code = randomBytes(24).toString('hex');
  const cookies = cookiePair(stateCookie[0]!);
  const params = new URLSearchParams({ state, code });
  return { cookies, params, challenge, code, state };
}

async function verifyLink(
  pending: Awaited<ReturnType<typeof pendingLink>>,
  cookie: string,
  token: string,
  beforeReply?: () => Promise<void>,
) {
  const prior = exchangeCount;
  exchange = {
    code: pending.code,
    challenge: pending.challenge,
    token,
    ...(beforeReply ? { beforeReply } : {}),
  };
  const response = await callbackRequest(pending.params, cookie + '; ' + pending.cookies);
  assert.equal(exchangeCount, prior + 1);
  assert.equal(exchange, undefined);
  assert.equal(response.status, 303);
  return response;
}

async function assertRotationRollback() {
  const owner = await linkAccount('rollback');
  const second = await post('sign-in/email', { email: owner.email, password });
  const otherCookie = cookiePair(sessionCookie(second)!);
  const started = await pendingLink(owner.cookie);
  const [sessions] = await database.execute<RowDataPacket[]>(
    'SELECT id FROM session WHERE userId = ? ORDER BY createdAt DESC',
    [owner.id],
  );
  const blocker = await database.getConnection();
  let pending: Promise<Response> | undefined;
  try {
    await blocker.beginTransaction();
    await blocker.execute('SELECT id FROM session WHERE id = ? FOR UPDATE', [sessions[0]?.id]);
    pending = verifyLink(
      started,
      owner.cookie,
      idToken('synthetic-link-rollback', owner.email, {}),
    );
    const scope = createHash('sha256')
      .update('mudra-google-state:' + started.state)
      .digest('hex');
    let killed = false;
    for (let attempt = 0; attempt < 150; attempt++) {
      const [locked] = await database.execute<RowDataPacket[]>('SELECT IS_USED_LOCK(?) AS owner', [
        scope,
      ]);
      const connectionId = Number(locked[0]?.owner);
      const [queries] = await database.query<RowDataPacket[]>('SHOW FULL PROCESSLIST');
      const operation = queries.find((row) => Number(row.Id) === connectionId)?.Info;
      if (
        Number.isSafeInteger(connectionId) &&
        connectionId > 0 &&
        typeof operation === 'string' &&
        /delete from [`" ]*session/i.test(operation)
      ) {
        // At this point the credential insert happened in the same transaction as rotation.
        await database.query('KILL CONNECTION ' + connectionId);
        killed = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.equal(killed, true, 'Expected the callback to wait on its session revocation');
  } finally {
    await blocker.rollback();
    blocker.release();
  }
  assert.equal((await pending)?.headers.get('location'), linkDenied);
  assert.equal((await accountRows(owner.email)).length, 1);
  assert.ok(await browserSession(owner.cookie));
  assert.ok(await browserSession(otherCookie));
  assert.equal(
    (await callbackRequest(started.params, owner.cookie + '; ' + started.cookies)).headers.get(
      'location',
    ),
    linkDenied,
  );
}

async function googleLinkWindow() {
  const [rows] = await database.query<RowDataPacket[]>(
    'SELECT FLOOR(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) / 900) AS windowNumber',
  );
  const windowNumber = Number(rows[0]?.windowNumber);
  assert.ok(Number.isSafeInteger(windowNumber) && windowNumber > 0);
  return windowNumber;
}

async function assertLinkPasswordQuota(controlCookie: string) {
  for (let sample = 1; sample <= 2; sample++) {
    const limited = await linkAccount('quota-' + sample);
    const startWindow = await googleLinkWindow();
    for (let attempt = 0; attempt < 5; attempt++) {
      assert.equal(
        (await linkStart(limited.cookie, { currentPassword: 'Wrong password' })).status,
        401,
      );
    }
    const denial = await linkStart(limited.cookie);
    const control = await linkStart(controlCookie);
    const endWindow = await googleLinkWindow();

    // The real limiter uses fixed MySQL-clock windows. Retry only a measured rollover.
    if (startWindow !== endWindow) {
      console.log('Google link password quota sample crossed a database window');
      continue;
    }
    assert.equal(denial.status, 429, 'Five failures in one window must exhaust the account quota');
    assert.ok(Number(denial.headers.get('retry-after')) > 0);
    assert.equal(control.status, 200, 'A separate account on the same peer must still be admitted');
    return;
  }
  assert.fail('Could not observe the Google link password quota inside one database window');
}

async function testExplicitLink() {
  const owner = await linkAccount('owner');
  const other = await linkAccount('other');
  const unverified = await linkAccount('unverified', false);
  const second = await post('sign-in/email', { email: owner.email, password });
  const secondCookie = cookiePair(sessionCookie(second)!);
  assert.equal((await linkStart(unverified.cookie)).status, 403);
  assert.equal((await linkStart(owner.cookie, { currentPassword: 'wrong password' })).status, 401);
  assert.equal(
    (await linkStart(owner.cookie, { currentPassword: password, provider: 'google' })).status,
    400,
  );
  const started = await pendingLink(owner.cookie);
  const before = exchangeCount;
  assert.equal((await callbackRequest(started.params)).headers.get('location'), linkDenied);
  assert.equal(
    (await callbackRequest(started.params, started.cookies)).headers.get('location'),
    linkDenied,
  );
  assert.equal(
    (await callbackRequest(started.params, secondCookie + '; ' + started.cookies)).headers.get(
      'location',
    ),
    linkDenied,
  );
  assert.equal(
    (await callbackRequest(started.params, other.cookie + '; ' + started.cookies)).headers.get(
      'location',
    ),
    linkDenied,
  );
  assert.equal(exchangeCount, before);

  const linkedSubject = 'synthetic-explicit-link-owner';
  const token = idToken(linkedSubject, owner.email, {});
  const success = await verifyLink(started, owner.cookie, token);
  assert.equal(success.headers.get('location'), linkOkay);
  const issued = success.headers.getSetCookie();
  assert.equal(issued.length, 1);
  const current = cookiePair(sessionCookie(success)!);
  assert.ok((await browserSession(current))?.user.id === owner.id);
  assert.equal(await browserSession(owner.cookie), null);
  assert.equal(await browserSession(secondCookie), null);
  assert.ok(await browserSession(other.cookie));

  const accounts = await accountRows(owner.email);
  const saved = accounts.find((row) => row.providerId === 'google');
  assert.equal(accounts.length, 2);
  assert.equal(saved?.id, owner.id);
  assert.equal(saved?.accountId, linkedSubject);
  assert.equal(saved?.name, 'Link owner');
  for (const field of [
    'accessToken',
    'refreshToken',
    'idToken',
    'accessTokenExpiresAt',
    'refreshTokenExpiresAt',
  ])
    assert.equal(saved?.[field], null);
  const repeat = await callbackRequest(started.params, current + '; ' + started.cookies);
  assert.equal(repeat.headers.get('location'), linkDenied);
  assert.equal(exchangeCount, before + 1);

  // The first response may be lost. A new explicitly authorized attempt returns idempotent success.
  const retry = await verifyLink(await pendingLink(current), current, token);
  assert.equal(retry.headers.get('location'), linkOkay);
  assert.equal(retry.headers.getSetCookie().length, 0);
  assert.ok(await browserSession(current));
  assert.deepEqual(await accountRows(owner.email), accounts);
  const googleLogin = await complete(token);
  assert.equal(googleLogin.location, origin + '/dashboard');
  assert.ok(googleLogin.sessionCookie);
  assert.equal((await browserSession(googleLogin.sessionCookie)).user.id, owner.id);

  const collision = await verifyLink(
    await pendingLink(other.cookie),
    other.cookie,
    idToken(linkedSubject, other.email, {}),
  );
  assert.equal(collision.headers.get('location'), linkDenied);
  assert.equal((await accountRows(other.email)).length, 1);
  const mismatch = await verifyLink(
    await pendingLink(other.cookie),
    other.cookie,
    idToken('synthetic-link-mismatch', owner.email, {}),
  );
  assert.equal(mismatch.headers.get('location'), linkDenied);

  const expired = await pendingLink(other.cookie);
  const key = createHmac('sha256', gateKey)
    .update(JSON.stringify(['state', expired.state]))
    .digest('hex');
  await database.execute(
    'UPDATE verification SET expiresAt=CURRENT_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE identifier=?',
    ['mudra:google-link:' + key],
  );
  const beforeExpiry = exchangeCount;
  assert.equal(
    (await callbackRequest(expired.params, other.cookie + '; ' + expired.cookies)).headers.get(
      'location',
    ),
    linkDenied,
  );
  assert.equal(exchangeCount, beforeExpiry);

  const changed = await linkAccount('reset');
  const bridge = createRecoveryBridge({ database, locks, origin, secret, gateKey });
  const reset = await bridge.issue(changed.id, 'RESET_PASSWORD');
  assert.ok(reset);
  const raced = await verifyLink(
    await pendingLink(changed.cookie),
    changed.cookie,
    idToken('synthetic-link-reset', changed.email, {}),
    async () => {
      assert.equal(
        await bridge.reset(changed.id, reset, 'Synthetic-new-link-reset-password'),
        true,
      );
    },
  );
  assert.equal(raced.headers.get('location'), linkDenied);
  assert.equal((await accountRows(changed.email)).length, 1);
  assert.equal(await browserSession(changed.cookie), null);
  const cancelled = await pendingLink(other.cookie);
  const cancelParams = new URLSearchParams({ state: cancelled.state, error: 'access_denied' });
  assert.equal(
    (await callbackRequest(cancelParams, other.cookie + '; ' + cancelled.cookies)).headers.get(
      'location',
    ),
    linkDenied,
  );
  await assertRotationRollback();

  await assertLinkPasswordQuota(current);
  console.log(
    'Google link: password proof, rotation, rollback, collisions, expiry, reset race, quota and idempotent retry passed',
  );
}

// The existing hosted acceptance remains unchanged. This extra candidate
// schema rehearsal is strictly confined to the disposable local CI database.
async function testDeletionGoogleAuthority() {
  const config = loadConfig();
  assert.equal(process.env.CI, 'true');
  assert.equal(config.DB_HOST, '127.0.0.1');
  assert.equal(config.DB_NAME, 'mudra_test');
  assert.equal(config.DB_USER, 'mudra_test');
  assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
  const db = createDatabase(config);
  const previousLocal = local;
  let created = false;
  let challengeCreated = false;
  try {
    await identityDeletionFenceMigration.up(db);
    created = true;
    await identityDeletionChallengeMigration.up(db);
    challengeCreated = true;
    const controlled = createIdentityComposition({
      database,
      locks,
      origin,
      secret,
      gateKey,
      rateKey: randomBytes(32),
      csrfKey: randomBytes(32),
      transport: async () => 'accepted',
      google: { clientId, clientSecret: 'synthetic-claims-only' },
      deletionRecovery: {
        async settleFence() {
          return 'pending';
        },
      },
    });
    const candidate = createApp(async () => {}, controlled.router).listen(0, '127.0.0.1');
    try {
      await once(candidate, 'listening');
      const bound = candidate.address();
      assert.ok(bound && typeof bound !== 'string');
      local = 'http://127.0.0.1:' + bound.port;
      const email = 'google-deletion-race@example.invalid';
      const token = idToken('synthetic-deletion-race', email, { hd: 'example.invalid' });
      const initial = await complete(token);
      assert.equal(initial.authenticated, true);
      const rows = await accountRows(email);
      const userId = rows[0]?.id;
      assert.ok(typeof userId === 'string');
      const [sessions] = await database.execute<RowDataPacket[]>(
        'SELECT id FROM session WHERE userId = ?',
        [userId],
      );
      assert.equal(sessions.length, 1);
      const sessionId = sessions[0]?.id;
      assert.ok(typeof sessionId === 'string');
      // The provider exchange occurs before acquiring the global account lock.
      // Deletion can win during the exchange and must deny the returning callback.
      const raced = await complete(token, false, async () => {
        const intent = await prepareDeletionFence(locks, { userId, sessionId }, async () => true);
        assert.ok(intent);
      });
      assert.equal(raced.authenticated, false);
      assert.equal(raced.location, failure);
      assert.equal((await complete(token)).authenticated, false);
      assert.deepEqual(await accountRows(email), rows);
      const [remaining] = await database.execute<RowDataPacket[]>(
        'SELECT id FROM session WHERE userId = ?',
        [userId],
      );
      assert.equal(remaining.length, 0);
      console.info('DELETION_GOOGLE_CALLBACK_AUTHORITY_PASS');

      // Exercise explicit linking in the deletion-enabled composition, not just
      // ordinary Google login. A stale proof must not attach a provider or rotate
      // a session after the fence commits.
      for (const order of ['before-exchange', 'during-exchange', 'after-link'] as const) {
        const owner = await linkAccount('deletion-' + order);
        const started = await pendingLink(owner.cookie);
        const original = await accountRows(owner.email);
        const linkToken = idToken('synthetic-deletion-link-' + order, owner.email, {});
        const fence = async () => {
          const [active] = await database.execute<RowDataPacket[]>(
            'SELECT id FROM session WHERE userId = ?',
            [owner.id],
          );
          assert.equal(active.length, 1);
          const sessionId = active[0]?.id;
          assert.ok(typeof sessionId === 'string');
          const intent = await prepareDeletionFence(
            locks,
            { userId: owner.id, sessionId },
            async () => true,
          );
          assert.ok(intent);
        };

        if (order === 'before-exchange') {
          await fence();
          const before = exchangeCount;
          const denied = await callbackRequest(
            started.params,
            owner.cookie + '; ' + started.cookies,
          );
          assert.equal(denied.headers.get('location'), linkDenied);
          assert.equal(denied.headers.getSetCookie().length, 0);
          assert.equal(exchangeCount, before);
        } else if (order === 'during-exchange') {
          const denied = await verifyLink(started, owner.cookie, linkToken, fence);
          assert.equal(denied.headers.get('location'), linkDenied);
          assert.equal(denied.headers.getSetCookie().length, 0);
        } else {
          const linked = await verifyLink(started, owner.cookie, linkToken);
          assert.equal(linked.headers.get('location'), linkOkay);
          const replacement = sessionCookie(linked);
          assert.ok(replacement);
          assert.equal((await browserSession(cookiePair(replacement))).user.id, owner.id);
          const linkedRows = await accountRows(owner.email);
          assert.equal(linkedRows.length, 2);
          assert.equal(
            linkedRows.find((row) => row.providerId === 'google')?.accountId,
            'synthetic-deletion-link-' + order,
          );
          await fence();
          assert.equal(await browserSession(cookiePair(replacement)), null);
          // Provider detachment is cleanup work, not part of the preparatory fence.
          assert.deepEqual(await accountRows(owner.email), linkedRows);
        }

        if (order !== 'after-link') assert.deepEqual(await accountRows(owner.email), original);
        assert.equal(await browserSession(owner.cookie), null);
        const [remaining] = await database.execute<RowDataPacket[]>(
          'SELECT id FROM session WHERE userId = ?',
          [owner.id],
        );
        assert.equal(remaining.length, 0);
      }
      console.info('DELETION_GOOGLE_LINK_AUTHORITY_PASS');

      // Owner-approved ordering: ordinary Google authentication can create a
      // new identity after physical removal. Account-bound proofs stay on the old ID.
      async function activeSessions(id: string) {
        const [rows] = await database.execute<RowDataPacket[]>(
          'SELECT id FROM session WHERE userId = ?',
          [id],
        );
        return rows;
      }
      async function removeIdentity(id: string, email: string) {
        // Session IDs are intentionally absent from the public session projection.
        const sessions = await activeSessions(id);
        const sessionId = sessions[0]?.id;
        assert.ok(typeof sessionId === 'string');
        const identity = { userId: id, sessionId };
        const intent = await prepareDeletionFence(locks, identity, async () => true);
        assert.ok(intent);
        assert.equal((await activeSessions(id)).length, 0);
        const cleanup = createIdentityCleanup(
          locks,
          {
            async readDurableAccountIntent() {
              return intent;
            },
          },
          async () => true,
        );
        assert.equal(await cleanup(intent), 'identity-rows-removed');
        assert.equal((await accountRows(email)).length, 0);
        return { cleanup, intent };
      }

      // Deletion finishes during an already started provider exchange.
      const cleanupEmail = 'google-physical-deletion@example.invalid';
      const cleanupToken = idToken('synthetic-physical-deletion', cleanupEmail, {
        hd: 'example.invalid',
      });
      const originalLogin = await complete(cleanupToken);
      assert.ok(originalLogin.sessionCookie);
      const oldAccount = await browserSession(originalLogin.sessionCookie);
      const cleanupId: string = oldAccount.user.id;
      const retry: { cleanup?: () => Promise<unknown> } = {};
      const replacement = await complete(cleanupToken, false, async () => {
        const { cleanup, intent } = await removeIdentity(cleanupId, cleanupEmail);
        retry.cleanup = () => cleanup(intent);
      });
      assert.ok(replacement.sessionCookie);
      const replacementSession = await browserSession(replacement.sessionCookie);
      const replacementId: string = replacementSession.user.id;
      assert.notEqual(replacementId, cleanupId);
      assert.equal(await browserSession(originalLogin.sessionCookie), null);
      assert.equal((await activeSessions(cleanupId)).length, 0);
      assert.equal((await activeSessions(replacementId)).length, 1);
      const freshRows = await accountRows(cleanupEmail);
      assert.equal(freshRows.length, 1);
      assert.equal(freshRows[0]?.id, replacementId);
      assert.ok(retry.cleanup);
      assert.equal(await retry.cleanup(), 'identity-rows-removed');
      assert.equal((await browserSession(replacement.sessionCookie)).user.id, replacementId);
      assert.equal((await complete(cleanupToken)).authenticated, true);
      assert.equal((await accountRows(cleanupEmail))[0]?.id, replacementId);
      console.info('DELETION_GOOGLE_DELETE_FIRST_NEW_ID_PASS');

      // Login wins first: delete the original account and every session.
      const loginFirstEmail = 'google-login-first@example.invalid';
      const loginFirstToken = idToken('synthetic-login-first', loginFirstEmail, {
        hd: 'example.invalid',
      });
      const first = await complete(loginFirstToken);
      const second = await complete(loginFirstToken);
      assert.ok(first.sessionCookie && second.sessionCookie);
      const firstSession = await browserSession(first.sessionCookie);
      const secondSession = await browserSession(second.sessionCookie);
      assert.equal(firstSession.user.id, secondSession.user.id);
      const loginFirstId: string = firstSession.user.id;
      assert.equal((await activeSessions(loginFirstId)).length, 2);
      await removeIdentity(loginFirstId, loginFirstEmail);
      assert.equal(await browserSession(first.sessionCookie), null);
      assert.equal(await browserSession(second.sessionCookie), null);
      assert.equal((await activeSessions(loginFirstId)).length, 0);
      console.info('DELETION_GOOGLE_LOGIN_FIRST_REVOKE_ALL_PASS');

      // Another account's deletion cannot interrupt a valid unrelated login.
      const otherEmail = 'google-unrelated-login@example.invalid';
      const otherToken = idToken('synthetic-unrelated-login', otherEmail, {
        hd: 'example.invalid',
      });
      const other = await complete(otherToken);
      assert.ok(other.sessionCookie);
      const otherSession = await browserSession(other.sessionCookie);
      const unaffected = await complete(otherToken, false, async () => {
        await removeIdentity(replacementId, cleanupEmail);
      });
      assert.ok(unaffected.sessionCookie);
      assert.equal((await browserSession(unaffected.sessionCookie)).user.id, otherSession.user.id);
      assert.equal((await browserSession(other.sessionCookie)).user.id, otherSession.user.id);
      assert.equal(await browserSession(replacement.sessionCookie), null);
      assert.equal((await accountRows(cleanupEmail)).length, 0);
      console.info('DELETION_GOOGLE_UNRELATED_LOGIN_PASS');

      // Remove only the deleted account's pending explicit-link proof. Keep
      // the consumed state marker, so a link never falls through to sign-in.
      const linkOwner = await linkAccount('physical-cleanup');
      const linkOther = await linkAccount('physical-cleanup-other');
      const oldLink = await pendingLink(linkOwner.cookie);
      const otherLink = await pendingLink(linkOther.cookie);
      async function linkProof(state: string) {
        const key = createHmac('sha256', gateKey)
          .update(JSON.stringify(['state', state]))
          .digest('hex');
        const [rows] = await database.execute<RowDataPacket[]>(
          'SELECT value FROM verification WHERE identifier = ?',
          ['mudra:google-link:' + key],
        );
        assert.equal(rows.length, 1);
        return rows[0]?.value;
      }
      const untouchedProof = await linkProof(otherLink.state);
      assert.equal(JSON.parse(untouchedProof).userId, linkOther.id);
      await removeIdentity(linkOwner.id, linkOwner.email);
      assert.equal(await linkProof(oldLink.state), 'null');
      assert.equal(await linkProof(otherLink.state), untouchedProof);
      const newLogin = await complete(
        idToken('synthetic-link-cleanup-new', linkOwner.email, { hd: 'example.invalid' }),
      );
      assert.ok(newLogin.sessionCookie);
      assert.notEqual((await browserSession(newLogin.sessionCookie)).user.id, linkOwner.id);
      const priorExchange = exchangeCount;
      const deniedLink = await callbackRequest(
        oldLink.params,
        newLogin.sessionCookie + '; ' + oldLink.cookies,
      );
      assert.equal(deniedLink.headers.get('location'), linkDenied);
      assert.equal(exchangeCount, priorExchange);
      const validLink = await verifyLink(
        otherLink,
        linkOther.cookie,
        idToken('synthetic-link-cleanup-other', linkOther.email, {}),
      );
      assert.equal(validLink.headers.get('location'), linkOkay);
      console.info('DELETION_GOOGLE_LINK_PROOF_CLEANUP_PASS');
    } finally {
      await controlled.stopAndDrain(15000);
      await new Promise<void>((resolve, reject) =>
        candidate.close((error) => (error ? reject(error) : resolve())),
      );
    }
  } finally {
    local = previousLocal;
    if (challengeCreated) await db.schema.dropTable('identity_delete_challenge').execute();
    if (created) await db.schema.dropTable('identity_delete_fence').execute();
    await db.destroy();
  }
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
  await testExplicitLink();

  // Exhaust the peer quota after every sign-in assertion that needs available capacity.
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
  if (process.env.CI === 'true' && process.env.MUDRA_HOSTED_IDENTITY_FIXTURE !== '1') {
    await testDeletionGoogleAuthority();
  }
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
