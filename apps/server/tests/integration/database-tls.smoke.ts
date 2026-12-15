import assert from 'node:assert/strict';
import { sql } from 'kysely';
import { loadConfig, type Config } from '../../src/app/config.js';
import {
  checkDatabase,
  createDatabase,
  databasePoolOptions,
} from '../../src/infrastructure/database/database.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_NAME, 'mudra_tls_test');
assert.equal(config.DB_HOST, 'mudra-db.test');
assert.ok(config.DB_TLS_CA_FILE);
const wrongCa = process.env.MUDRA_TEST_WRONG_CA_FILE;
assert.ok(wrongCa);
const options = databasePoolOptions(config);
assert.equal(typeof options.ssl, 'object');
assert.ok(options.ssl && typeof options.ssl !== 'string');
assert.equal(options.ssl.rejectUnauthorized, true);
assert.equal(options.ssl.verifyIdentity, true);

async function withDatabase(
  settings: Config,
  run: (db: ReturnType<typeof createDatabase>) => Promise<void>,
) {
  const db = createDatabase(settings);
  try {
    await run(db);
  } finally {
    await db.destroy();
  }
}

await withDatabase(config, async (db) => {
  await checkDatabase(db);
  const result = await sql<{ Value: string }>`SHOW SESSION STATUS LIKE 'Ssl_cipher'`.execute(db);
  assert.ok(result.rows[0]?.Value);
});

for (const settings of [
  { ...config, DB_HOST: 'wrong-mudra-db.test' },
  { ...config, DB_TLS_CA_FILE: wrongCa },
]) {
  await assert.rejects(withDatabase(settings, checkDatabase), { code: 'HANDSHAKE_SSL_ERROR' });
}

const insecure = loadConfig({
  ...process.env,
  NODE_ENV: 'test',
  DB_HOST: '127.0.0.1',
  DB_TLS_CA_FILE: undefined,
});
await assert.rejects(withDatabase(insecure, checkDatabase), {
  code: 'ER_SECURE_TRANSPORT_REQUIRED',
});
console.log(
  'Database TLS smoke: valid identity, nonempty cipher, wrong CA, wrong hostname and plaintext rejection passed',
);
