import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { checkSessionActivity } from '../../src/domains/identity/session-activity.js';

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
const auth = createIdentity({ database, origin, secret: randomBytes(32).toString('hex') });
const password = 'Synthetic-only-passphrase-123';
const nextPassword = 'Synthetic-only-replacement-456';
// Direct library calls here are isolated feasibility probes, not mounted HTTP routes.
const post = (path: string, body: object, cookie?: string, requestOrigin = origin) =>
  auth.handler(
    new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: {
        origin: requestOrigin,
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
const session = async (cookie: string) =>
  (
    await auth.handler(
      new Request(origin + '/api/auth/get-session', { headers: { cookie } }),
    )
  ).json();
const rejected = (response: Response) => response.status >= 400 && response.status < 500;

async function fixture(label: string) {
  const email = label + '@example.invalid';
  const signup = await post('sign-up/email', { name: 'Synthetic', email, password });
  assert.equal(signup.status, 200);
  const first = cookieFrom(signup);
  const login = await post('sign-in/email', { email, password });
  assert.equal(login.status, 200);
  const second = cookieFrom(login);
  const a = await session(first);
  const b = await session(second);
  assert.ok(a && b && a.user.id === b.user.id && a.session.id !== b.session.id);
  return {
    email,
    first,
    second,
    userId: a.user.id as string,
    sessionId: a.session.id as string,
  };
}

async function clock(id: string) {
  const [rows] = await database.execute<RowDataPacket[]>(
    'SELECT createdAt, updatedAt, expiresAt FROM session WHERE id=?',
    [id],
  );
  assert.equal(rows.length, 1);
  return rows[0]!;
}

try {
  const fresh = await fixture('reauth-fresh');
  const stale = await fixture('reauth-stale');
  const change = (cookie: string, currentPassword: string, requestOrigin = origin) =>
    post(
      'change-password',
      { currentPassword, newPassword: nextPassword, revokeOtherSessions: true },
      cookie,
      requestOrigin,
    );
  const before = await clock(fresh.sessionId);
  assert.ok(rejected(await change(fresh.first, 'incorrect-password')));
  assert.ok(rejected(await change(fresh.first, password, 'https://foreign.example.invalid')));
  assert.deepEqual(await clock(fresh.sessionId), before);
  assert.ok(await session(fresh.second));
  const changed = await change(fresh.first, password);
  assert.equal(changed.status, 200);
  const replacement = cookieFrom(changed);
  const firstRemains = (await session(fresh.first)) !== null;
  const replacementSession = replacement ? await session(replacement) : null;
  assert.equal(await session(fresh.second), null);
  assert.ok(await session(stale.first));
  assert.ok(rejected(await post('sign-in/email', { email: fresh.email, password })));
  assert.equal(
    (await post('sign-in/email', { email: fresh.email, password: nextPassword })).status,
    200,
  );
  // Observe current-session behavior rather than assume the library rotates it.
  console.log(
    'Reauth fresh probe: credential change, other-session revocation, account isolation; ' +
      JSON.stringify({
        oldSessionRemains: firstRemains,
        replacementUsable: Boolean(replacementSession),
        replacementDistinct: Boolean(
          replacementSession && replacementSession.session.id !== fresh.sessionId,
        ),
      }),
  );

  // An idle-clock touch must not make an old login fresh.
  await database.execute(
    'UPDATE session SET createdAt=CURRENT_TIMESTAMP(3)-INTERVAL 11 MINUTE,updatedAt=CURRENT_TIMESTAMP(3)-INTERVAL 1 MINUTE WHERE id=?',
    [stale.sessionId],
  );
  assert.equal(await checkSessionActivity(database, stale, true), true);
  const touched = await clock(stale.sessionId);
  assert.ok(touched.updatedAt.getTime() > touched.createdAt.getTime());
  const staleChange = await change(stale.first, password);
  assert.ok(staleChange.status === 200 || rejected(staleChange));
  if (staleChange.status === 200) {
    // A correct password may be accepted by the library as proof. The approved
    // Mudra boundary must decide this explicitly; no public behavior is inferred.
    assert.equal(await session(stale.second), null);
    assert.ok(rejected(await post('sign-in/email', { email: stale.email, password })));
    assert.equal(
      (await post('sign-in/email', { email: stale.email, password: nextPassword })).status,
      200,
    );
  } else {
    assert.ok(await session(stale.first));
    assert.ok(await session(stale.second));
    assert.deepEqual(await clock(stale.sessionId), touched);
    assert.equal((await post('sign-in/email', { email: stale.email, password })).status, 200);
  }
  console.log(
    'Reauth stale probe: ' +
      JSON.stringify({ status: staleChange.status, accepted: staleChange.status === 200 }),
  );
} finally {
  await database.end();
}
