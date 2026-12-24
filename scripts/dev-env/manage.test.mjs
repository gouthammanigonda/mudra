import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  rollbackStarted,
  stopOwnedService,
  summarizeOperations,
  validateDevEnvironment,
} from './manage.mjs';

test('validateDevEnvironment rejects production and non-loopback settings', () => {
  const ok = validateDevEnvironment({ PORT: '3000', DB_HOST: '127.0.0.1', DB_PORT: '3306' });
  assert.equal(ok.apiPort, 3000);
  assert.equal(ok.dbHost, '127.0.0.1');

  assert.throws(() => validateDevEnvironment({ NODE_ENV: 'production' }), /NODE_ENV=production/);
  assert.throws(() => validateDevEnvironment({ DB_HOST: 'db.prod.example.com' }), /non-loopback DB_HOST/);
  assert.throws(() => validateDevEnvironment({ DB_TLS_CA_FILE: '/run/secrets/ca.pem' }), /DB_TLS_CA_FILE/);
  assert.throws(
    () => validateDevEnvironment({ MUDRA_API_PROXY_TARGET: 'https://api.example.com' }),
    /MUDRA_API_PROXY_TARGET/,
  );
  assert.throws(
    () => validateDevEnvironment({ MUDRA_DOCS_API_TARGET: 'http://10.0.0.5:3000' }),
    /MUDRA_DOCS_API_TARGET/,
  );
  assert.throws(() => validateDevEnvironment({ PORT: '99999' }), /Invalid PORT/);
});

test('stopOwnedService refuses to stop unrelated processes', () => {
  const signals = [];
  const killFn = (pid, sig) => signals.push([pid, sig]);
  const outcome = stopOwnedService(
    { pid: process.pid, marker: 'dev:api' },
    { readCommand: () => '/usr/bin/postgres -D /var/lib/data', killFn },
  );
  assert.equal(outcome, 'skipped-not-owned-or-stopped');
  assert.deepEqual(signals, []);

  const owned = stopOwnedService(
    { pid: process.pid, marker: 'dev:api' },
    { readCommand: () => 'node pnpm dev:api', killFn },
  );
  assert.equal(owned, 'stopped');
  assert.deepEqual(signals, [[process.pid, 'SIGTERM']]);
});

test('rollbackStarted stops services in reverse order on partial startup failure', async () => {
  const order = [];
  const results = await rollbackStarted(
    [
      { name: 'api', pid: 101, marker: 'dev:api' },
      { name: 'web', pid: 102, marker: 'dev:web' },
    ],
    (entry) => {
      order.push(entry.name);
      return 'stopped';
    },
  );
  assert.deepEqual(order, ['web', 'api']);
  assert.equal(results.length, 2);
});

test('summarizeOperations reports mounted-dev executable and blocked counts from catalog', async () => {
  const catalog = JSON.parse(
    await readFile(new URL('../api-docs/catalog.json', import.meta.url), 'utf8'),
  );
  const summary = summarizeOperations(catalog);
  assert.equal(summary.total, 63);
  assert.deepEqual(
    summary.interactive.map((o) => `${o.method} ${o.path}`).sort(),
    ['GET /api/v1/health/live', 'GET /api/v1/health/ready'],
  );
  assert.equal(summary.counts['controlled-composition'], 21);
  assert.equal(summary.counts['unmounted'], 5);
  assert.equal(summary.counts['planned'], 35);
});
