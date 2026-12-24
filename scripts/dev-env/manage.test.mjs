import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  acquireStartLock,
  assertServerEnvFileSafe,
  buildWebArgs,
  isProcessAlive,
  rollbackStarted,
  stopOwnedService,
  summarizeOperations,
  verifyOwnedProcess,
} from './manage.mjs';
import { validateDevEnvironment } from './manage.mjs';

test('validateDevEnvironment rejects production, remote, injection, and colliding port settings', () => {
  const ok = validateDevEnvironment({
    PORT: '3000',
    MUDRA_WEB_PORT: '5173',
    MUDRA_DOCS_PORT: '4174',
    DB_HOST: '127.0.0.1',
    DB_PORT: '3306',
    DB_NAME: 'mudra_dev',
    COMPOSE_PROJECT_NAME: 'mudra-isolated-1',
  });
  assert.equal(ok.apiPort, 3000);
  assert.equal(ok.composeProject, 'mudra-isolated-1');

  assert.throws(() => validateDevEnvironment({ NODE_ENV: 'production' }), /NODE_ENV=production/);
  assert.throws(() => validateDevEnvironment({ APP_ENV: 'production' }), /APP_ENV=production/);
  assert.throws(() => validateDevEnvironment({ MUDRA_ENV: 'production' }), /MUDRA_ENV=production/);
  assert.throws(() => validateDevEnvironment({ DB_HOST: 'db.prod.example.com' }), /non-loopback DB_HOST/);
  assert.throws(() => validateDevEnvironment({ DB_TLS_CA_FILE: '/run/secrets/ca.pem' }), /DB_TLS_CA_FILE/);
  assert.throws(
    () => validateDevEnvironment({ DATABASE_URL: 'mysql://u:p@db.prod.example.com:3306/mudra' }),
    /non-loopback DATABASE_URL/,
  );
  assert.throws(
    () => validateDevEnvironment({ MUDRA_API_PROXY_TARGET: 'https://api.example.com' }),
    /MUDRA_API_PROXY_TARGET/,
  );
  assert.throws(
    () => validateDevEnvironment({ MUDRA_DOCS_API_TARGET: 'http://10.0.0.5:3000' }),
    /MUDRA_DOCS_API_TARGET/,
  );
  assert.throws(() => validateDevEnvironment({ DB_NAME: "mudra'; DROP TABLE x;--" }), /Invalid DB_NAME/);
  assert.throws(() => validateDevEnvironment({ COMPOSE_PROJECT_NAME: '../bad' }), /Invalid COMPOSE_PROJECT_NAME/);
  assert.throws(() => validateDevEnvironment({ PORT: '99999' }), /Invalid PORT/);
  assert.throws(
    () => validateDevEnvironment({ PORT: '4000', MUDRA_DOCS_PORT: '4000' }),
    /must be distinct/,
  );
});

test('assertServerEnvFileSafe rejects production or hosted DB settings in .env', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mudra-env-test-'));
  try {
    const safePath = join(dir, 'safe.env');
    await writeFile(safePath, 'DB_HOST=127.0.0.1\nNODE_ENV=development\n');
    await assertServerEnvFileSafe(safePath);

    const prodPath = join(dir, 'prod.env');
    await writeFile(prodPath, 'NODE_ENV=production\n');
    await assert.rejects(() => assertServerEnvFileSafe(prodPath), /NODE_ENV=production/);

    const tlsPath = join(dir, 'tls.env');
    await writeFile(tlsPath, 'DB_TLS_CA_FILE=/etc/ssl/ca.pem\n');
    await assert.rejects(() => assertServerEnvFileSafe(tlsPath), /DB_TLS_CA_FILE/);

    const remotePath = join(dir, 'remote.env');
    await writeFile(remotePath, 'DB_HOST=10.20.30.40\n');
    await assert.rejects(() => assertServerEnvFileSafe(remotePath), /non-loopback DB_HOST/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('stopOwnedService refuses unrelated processes and PID-reuse mismatches', async () => {
  const signals = [];
  const killFn = (pid, sig) => signals.push([pid, sig]);
  const outcome = await stopOwnedService(
    { pid: process.pid, pgid: process.pid, marker: 'dev:api', lstart: 'Mon Jan 1' },
    {
      readCommand: () => '/usr/bin/postgres -D /var/lib/data',
      readStartTime: () => 'Mon Jan 1',
      killFn,
      skipWait: true,
    },
  );
  assert.equal(outcome, 'skipped-not-owned-or-stopped');
  assert.deepEqual(signals, []);

  const reused = verifyOwnedProcess(
    process.pid,
    'dev:api',
    () => 'node pnpm dev:api',
    'Mon Jan 1',
    () => 'Tue Jan 2',
  );
  assert.equal(reused, false);

  const owned = await stopOwnedService(
    { pid: process.pid, pgid: process.pid, marker: 'dev:api', lstart: 'Mon Jan 1' },
    {
      readCommand: () => 'node pnpm dev:api',
      readStartTime: () => 'Mon Jan 1',
      killFn,
      skipWait: true,
    },
  );
  assert.equal(owned, 'stopped');
  assert.deepEqual(signals, [[-process.pid, 'SIGTERM']]);
});

test('stopOwnedService terminates an owned detached process group including child without touching siblings', async () => {
  const unrelated = spawn(process.execPath, ['-e', 'setInterval(()=>{}, 1000)'], { stdio: 'ignore' });
  const parent = spawn(
    process.execPath,
    [
      '-e',
      'const { spawn } = require("node:child_process"); const c = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], { stdio: "ignore" }); console.log(c.pid); setInterval(()=>{}, 1000);',
    ],
    { detached: true, stdio: ['ignore', 'pipe', 'ignore'] },
  );
  let childPid;
  try {
    const [chunk] = await once(parent.stdout, 'data');
    childPid = Number(chunk.toString('utf8').trim());
    assert.ok(Number.isInteger(childPid) && childPid > 0);
    const lstart = execFileSync('ps', ['-p', String(parent.pid), '-o', 'lstart='], { encoding: 'utf8' }).trim();
    const outcome = await stopOwnedService({
      pid: parent.pid,
      pgid: parent.pid,
      marker: 'setInterval',
      lstart,
    });
    assert.equal(outcome, 'stopped');
    assert.equal(isProcessAlive(parent.pid), false);
    // Allow brief kernel reap for child process in the same group.
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(isProcessAlive(childPid), false);
    assert.equal(isProcessAlive(unrelated.pid), true);
  } finally {
    if (isProcessAlive(unrelated.pid)) unrelated.kill('SIGKILL');
    if (childPid && isProcessAlive(childPid)) process.kill(childPid, 'SIGKILL');
    if (parent.pid && isProcessAlive(parent.pid)) process.kill(-parent.pid, 'SIGKILL');
  }
});

test('acquireStartLock rejects concurrent start and reclaims stale lock', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mudra-lock-test-'));
  const lockFile = join(dir, 'start.lock');
  try {
    const release = await acquireStartLock(lockFile);
    await assert.rejects(() => acquireStartLock(lockFile), /already in progress/);
    await release();

    await writeFile(lockFile, JSON.stringify({ pid: 999999, lstart: 'dead' }) + '\n');
    const release2 = await acquireStartLock(lockFile, { aliveFn: (pid) => pid === process.pid });
    await release2();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('rollbackStarted stops services in reverse order on partial startup failure', async () => {
  const order = [];
  const results = await rollbackStarted(
    [
      { name: 'api', pid: 101, marker: 'dev:api' },
      { name: 'web', pid: 102, marker: 'dev:web' },
    ],
    async (entry) => {
      order.push(entry.name);
      return 'stopped';
    },
  );
  assert.deepEqual(order, ['web', 'api']);
  assert.equal(results.length, 2);
});

test('buildWebArgs passes custom port flags without literal double-dash', () => {
  assert.deepEqual(buildWebArgs(5173), ['dev:web']);
  assert.deepEqual(buildWebArgs(5174), ['dev:web', '--port', '5174', '--strictPort']);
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
