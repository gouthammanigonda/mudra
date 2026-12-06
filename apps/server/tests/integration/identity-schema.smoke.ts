import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { createPool, type RowDataPacket } from 'mysql2/promise';
import { loadConfig } from '../../src/app/config.js';
import { identitySchema } from '../../src/infrastructure/database/identity-schema.js';

const config = loadConfig();
assert.equal(process.env.CI, 'true');
assert.equal(config.DB_NAME, 'mudra_test');
const pool = createPool({
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  timezone: 'Z',
  connectionLimit: 2,
});
const options = {
  database: pool,
  baseURL: 'http://localhost:3000',
  secret: randomBytes(32).toString('hex'),
  emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
  session: {
    expiresIn: 7 * 24 * 60 * 60,
    disableSessionRefresh: true,
    cookieCache: { enabled: false },
  },
} satisfies BetterAuthOptions;

try {
  // The production migration command has already applied the reviewed DDL.
  // Never call the library's auto-migration here.
  const tables = ['user', 'account', 'session', 'verification'] as const;
  for (const table of tables) {
    const [rows] = await pool.query<RowDataPacket[]>('SHOW CREATE TABLE ??', [table]);
    assert.equal(rows.length, 1);
    const ddl = rows[0]?.['Create Table'];
    assert.equal(typeof ddl, 'string');
    assert.equal(ddl, identitySchema[table], `Schema drift: ${table}`);
  }
  const auth = betterAuth(options);
  const request = (path: string, body: object, cookie?: string) =>
    auth.handler(
      new Request('http://localhost:3000/api/auth/' + path, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:3000',
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify(body),
      }),
    );
  const sign = await request('sign-up/email', {
    name: 'Synthetic',
    email: 'identity-schema@example.invalid',
    password: 'Synthetic-only-passphrase-123',
  });
  assert.equal(sign.status, 200);
  const cookie = sign.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  assert.ok(cookie.includes('session_token'));
  const getSession = () =>
    auth.handler(
      new Request('http://localhost:3000/api/auth/get-session', { headers: { cookie } }),
    );
  assert.equal((await (await getSession()).json()).user.email, 'identity-schema@example.invalid');
  const logout = await request('sign-out', {}, cookie);
  assert.equal(logout.status, 200);
  assert.equal(await (await getSession()).json(), null);
  console.log('Reviewed identity schema and isolated signup/session/logout passed');
} finally {
  await pool.end();
}
