import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { loadConfig } from '../../src/app/config.js';
import { createDatabase } from '../../src/infrastructure/database/database.js';
import { migrateDatabase } from '../../src/infrastructure/database/migrations.js';
import { runtimeConfigMigrations } from '../../src/infrastructure/database/runtime-config-migrations.js';

// Reuse the existing disposable, certificate-validated CI fixture only.
assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_NAME, 'mudra_tls_test');
assert.equal(config.DB_HOST, 'mudra-db.test');
assert.equal(config.DB_USER, 'mudra_tls');
assert.equal(config.DB_PASSWORD, 'synthetic-tls-only');
assert.ok(config.DB_TLS_CA_FILE);
const db = createDatabase(config);
const entry = fileURLToPath(
  new URL('../../dist/entrypoints/configured-preview.js', import.meta.url),
);

async function freePort() {
  const listener = createServer().listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const address = listener.address();
  assert.ok(address && typeof address !== 'string');
  await new Promise<void>((resolve, reject) => {
    listener.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
}

function launch(port: number, overrides: NodeJS.ProcessEnv = {}) {
  // Explicit synthetic environment: never inherit actual provider credentials.
  const child = spawn(process.execPath, [entry], {
    env: {
      NODE_ENV: 'production',
      PORT: String(port),
      DB_HOST: config.DB_HOST,
      DB_PORT: String(config.DB_PORT),
      DB_NAME: config.DB_NAME,
      DB_USER: config.DB_USER,
      DB_PASSWORD: config.DB_PASSWORD,
      DB_TLS_CA_FILE: config.DB_TLS_CA_FILE,
      MUDRA_PREVIEW_ENABLED: '1',
      MUDRA_PUBLIC_ORIGIN: 'https://mudra.example.invalid',
      MUDRA_AUTH_SECRET: randomBytes(32).toString('hex'),
      MUDRA_GATE_KEY: randomBytes(32).toString('hex'),
      MUDRA_RATE_KEY: randomBytes(32).toString('hex'),
      MUDRA_CSRF_KEY: randomBytes(32).toString('hex'),
      MUDRA_GOOGLE_ID: 'synthetic.apps.googleusercontent.com',
      MUDRA_GOOGLE_SECRET: 'synthetic-only',
      MUDRA_RESEND_KEY: 'synthetic-only',
      MUDRA_RESEND_FROM: 'fixture@example.invalid',
      ...overrides,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout?.on('data', (chunk: Buffer) => {
    output = (output + chunk.toString('utf8')).slice(-4096);
  });
  child.stderr?.resume();
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
    (resolve, reject) => {
      child.once('error', reject);
      child.once('exit', (code, signal) => resolve({ code, signal }));
    },
  );
  async function waitExit(timeoutMs: number) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        exited,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Configured subprocess exit deadline exceeded')),
            timeoutMs,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    child,
    waitExit,
    listening: () => output.includes('Configured preview listening on private ingress'),
  };
}

async function failedStart(overrides: NodeJS.ProcessEnv = {}) {
  const port = await freePort();
  const process = launch(port, overrides);
  try {
    assert.deepEqual(await process.waitExit(10000), { code: 1, signal: null });
    assert.equal(process.listening(), false);
  } finally {
    if (process.child.exitCode === null && process.child.signalCode === null) {
      process.child.kill('SIGKILL');
      await process.waitExit(5000);
    }
  }
}

async function gracefulSignal(signal: 'SIGTERM' | 'SIGINT') {
  const port = await freePort();
  const process = launch(port);
  const base = 'http://127.0.0.1:' + port;
  try {
    const deadline = performance.now() + 10000;
    while (!process.listening() && performance.now() < deadline) {
      assert.equal(process.child.exitCode, null);
      assert.equal(process.child.signalCode, null);
      await delay(50);
    }
    assert.equal(process.listening(), true);
    const ready = await fetch(base + '/api/v1/health/ready', { signal: AbortSignal.timeout(3000) });
    assert.equal(ready.status, 200);
    await ready.arrayBuffer();
    const advisory = await fetch(base + '/api/v1/config/limits', {
      headers: { 'x-mudra-ingress-peer': '192.0.2.1' },
      signal: AbortSignal.timeout(3000),
    });
    assert.equal(advisory.status, 401);
    assert.equal(advisory.headers.get('cache-control'), 'private, no-store');
    await advisory.arrayBuffer();
    const admin = await fetch(base + '/api/v1/admin/config/history', {
      signal: AbortSignal.timeout(3000),
    });
    assert.equal(admin.status, 404);
    await admin.arrayBuffer();
    assert.equal(process.child.kill(signal), true);
    assert.deepEqual(await process.waitExit(17000), { code: 0, signal: null });
  } finally {
    if (process.child.exitCode === null && process.child.signalCode === null) {
      process.child.kill('SIGKILL');
      await process.waitExit(5000);
    }
  }
}

try {
  assert.equal((await migrateDatabase(db)).length, 6);
  await failedStart();
  await assert.rejects(sql`SELECT revision FROM runtime_product_config`.execute(db));
  assert.equal((await migrateDatabase(db, runtimeConfigMigrations)).length, 3);
  await failedStart({ MUDRA_CONFIG_OWNER_USER_ID: ' invalid' });
  await sql`UPDATE runtime_product_config SET schema_version = 2 WHERE id = 1`.execute(db);
  try {
    await failedStart();
  } finally {
    await sql`UPDATE runtime_product_config SET schema_version = 1 WHERE id = 1`.execute(db);
  }
  await gracefulSignal('SIGTERM');
  await gracefulSignal('SIGINT');
  const active = await sql<{
    revision: string;
  }>`SELECT CAST(revision AS CHAR) AS revision FROM runtime_product_config WHERE id = 1`.execute(
    db,
  );
  assert.equal(active.rows[0]?.revision, '1');
  console.info('CFG_CONFIGURED_PROCESS_SIGNAL_PASS');
} finally {
  await db.destroy();
}
