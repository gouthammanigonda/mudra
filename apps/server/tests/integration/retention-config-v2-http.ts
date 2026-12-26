import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createPool } from 'mysql2';
import { sql } from 'kysely';
import type { loadConfig } from '../../src/app/config.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createAccountCsrf } from '../../src/domains/identity/account-csrf.js';
import { createRuntimeConfigPrototypeV2 } from '../../src/app/runtime-config-prototype.js';
import type { RuntimeConfigDb } from '../../src/infrastructure/database/runtime-config-repository.js';
import { seedLimits } from '../../src/domains/runtime-config/limits.js';
import { seedPolicyV2 } from '../../src/domains/runtime-config/retention-policy.js';

// Called only by the isolated document-persistence fixture after its v2 upgrade.
export async function verifyRetentionConfigHttp(
  db: RuntimeConfigDb,
  config: ReturnType<typeof loadConfig>,
) {
  assert.equal(process.env.CI, 'true');
  assert.ok(['mudra_doc_fresh_test', 'mudra_doc_upgrade_test'].includes(config.DB_NAME));
  assert.equal(config.DB_HOST, '127.0.0.1');
  const pool = createPool({
    host: config.DB_HOST,
    port: config.DB_PORT,
    database: config.DB_NAME,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    timezone: 'Z',
    connectionLimit: 4,
    queueLimit: 8,
    connectTimeout: 2000,
  });
  try {
    const origin = 'https://mudra.example.invalid';
    const identity = {
      database: pool.promise(),
      origin,
      secret: randomBytes(32).toString('hex'),
    };
    const auth = createIdentity(identity);
    const password = 'Synthetic-retention-passphrase-123';
    const signup = await auth.handler(
      new Request(origin + '/api/auth/sign-up/email', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'retention-operator@example.invalid',
          name: 'Synthetic',
          password,
        }),
      }),
    );
    assert.equal(signup.status, 200);
    const cookie = signup.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    const { user } = await signup.json();
    assert.equal(typeof user.id, 'string');
    await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${user.id}`.execute(db);
    const csrfKey = randomBytes(32);
    const csrf = createAccountCsrf({ ...identity, auth, key: csrfKey });
    const inspected = await csrf.inspect(
      new Request(origin + '/api/auth/get-session', {
        headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
      }),
    );
    assert.ok(inspected);
    const { handle } = createRuntimeConfigPrototypeV2({
      db,
      locks: pool,
      identity,
      ownerId: user.id,
      csrfKey,
      rateKey: randomBytes(32),
      accountCsrf: csrf,
    });
    const get = (path: string, authorized = true) =>
      handle(new Request(origin + path, { headers: authorized ? { cookie } : {} }), '192.0.2.1');
    const patch = (changes: unknown, revision = '2') =>
      handle(
        new Request(origin + '/api/v1/admin/config/limits', {
          method: 'PATCH',
          headers: {
            origin,
            cookie,
            'content-type': 'application/json',
            'x-mudra-csrf': inspected.csrfToken,
          },
          body: JSON.stringify({ expectedRevision: revision, currentPassword: password, changes }),
        }),
        '192.0.2.1',
      );
    const advisory = await get('/api/v1/config/limits');
    assert.equal(advisory.status, 200);
    assert.deepEqual(await advisory.json(), { data: { revision: '2', limits: seedLimits } });
    const noop = await patch({ completedRetentionDays: 90 });
    assert.equal(noop.status, 200);
    assert.deepEqual(await noop.json(), { data: { revision: '2', limits: seedPolicyV2 } });
    assert.equal((await patch({ completedRetentionDays: 60 })).status, 422);
    assert.equal((await patch({ unknownKey: 1 })).status, 400);
    assert.equal((await patch({ completedRetentionDays: 90 }, '1')).status, 409);
    assert.equal((await get('/api/v1/admin/config/history', false)).status, 401);
    const history = await get('/api/v1/admin/config/history');
    assert.equal(history.status, 200);
    const { data } = await history.json();
    assert.equal(data[0]?.schemaVersion, 2);
    assert.equal(data[0]?.previousSchemaVersion, 1);
    assert.equal(data[0]?.actorUserId, null);
    assert.deepEqual(data[0]?.newLimits, seedPolicyV2);
    console.info('RETENTION_CONFIG_V2_HTTP_PASS');
  } finally {
    await pool.promise().end();
  }
}
