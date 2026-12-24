#!/usr/bin/env node
/**
 * DEV-ENV-01: Local development stack orchestrator (pnpm dev:start / dev:stop / dev:status).
 * Reuses existing compose.yaml (MySQL 8.4), dev:api, dev:web and docs:api (DEV Scalar).
 * Preserves local data, rejects production configs, tracks only Mudra-owned PIDs,
 * handles partial startup failures and never stops unrelated services.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const repoRoot = resolve(import.meta.dirname, '../..');
const stateDir = resolve(repoRoot, '.mudra-dev');
const stateFile = resolve(stateDir, 'state.json');
const catalogFile = resolve(repoRoot, 'scripts/api-docs/catalog.json');

const DEFAULTS = Object.freeze({
  apiPort: 3000,
  webPort: 5173,
  docsPort: 4174,
  dbHost: '127.0.0.1',
  dbPort: 3306,
});

function isLoopbackHost(host) {
  return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
}

export function validateDevEnvironment(env = process.env) {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to start DEV environment with NODE_ENV=production');
  }
  const dbHost = env.DB_HOST ?? DEFAULTS.dbHost;
  if (!isLoopbackHost(dbHost)) {
    throw new Error(`Refusing non-loopback DB_HOST in DEV environment: ${dbHost}`);
  }
  for (const key of ['MUDRA_API_PROXY_TARGET', 'MUDRA_DOCS_API_TARGET']) {
    const raw = env[key];
    if (!raw) continue;
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error(`Invalid ${key}: ${raw}`);
    }
    if (parsed.protocol !== 'http:' || !isLoopbackHost(parsed.hostname)) {
      throw new Error(`Refusing non-loopback ${key} in DEV environment: ${raw}`);
    }
  }
  if (env.DB_TLS_CA_FILE) {
    throw new Error('Refusing hosted DB_TLS_CA_FILE configuration in DEV-ENV-01');
  }
  const apiPort = Number(env.PORT ?? DEFAULTS.apiPort);
  const dbPort = Number(env.DB_PORT ?? DEFAULTS.dbPort);
  if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) {
    throw new Error('Invalid PORT');
  }
  if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) {
    throw new Error('Invalid DB_PORT');
  }
  return {
    apiPort,
    webPort: DEFAULTS.webPort,
    docsPort: DEFAULTS.docsPort,
    dbHost,
    dbPort,
  };
}

export function summarizeOperations(catalog) {
  const entries = Object.entries(catalog.operations ?? {});
  const interactive = entries
    .filter(([, e]) => catalog.statuses?.[e.status]?.interactive === true)
    .map(([id, e]) => ({ id, method: e.method, path: e.path }));
  const counts = {};
  for (const [, e] of entries) {
    counts[e.status] = (counts[e.status] ?? 0) + 1;
  }
  return { interactive, counts, total: entries.length };
}

export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function verifyOwnedProcess(pid, marker, readCommand = defaultReadCommand) {
  if (!isProcessAlive(pid) || !marker) return false;
  const cmd = readCommand(pid);
  return typeof cmd === 'string' && cmd.includes(marker);
}

function defaultReadCommand(pid) {
  try {
    return execFileSync('ps', ['-p', String(pid), '-o', 'command='], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

export function checkTcpPort(host, port, timeoutMs = 500) {
  return new Promise((resolvePromise) => {
    const socket = createConnection({ host, port });
    const done = (open) => {
      socket.removeAllListeners();
      socket.destroy();
      resolvePromise(open);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

async function waitForPort(host, port, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await checkTcpPort(host, port, 500)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function loadState(path = stateFile) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return { services: {}, mysqlStartedByTool: false };
  }
}

async function saveState(state, path = stateFile) {
  await mkdir(resolve(path, '..'), { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
}

export function stopOwnedService(entry, opts = {}) {
  const readCommand = opts.readCommand ?? defaultReadCommand;
  const killFn = opts.killFn ?? ((pid, sig) => process.kill(pid, sig));
  if (!entry || !verifyOwnedProcess(entry.pid, entry.marker, readCommand)) {
    return 'skipped-not-owned-or-stopped';
  }
  try {
    killFn(entry.pid, 'SIGTERM');
    return 'stopped';
  } catch {
    return 'already-exited';
  }
}

export async function rollbackStarted(started, stopFn = stopOwnedService) {
  const results = [];
  for (const entry of [...started].reverse()) {
    results.push({ name: entry.name, outcome: stopFn(entry) });
  }
  return results;
}

function defaultSpawnService(name, args, env) {
  const child = spawn('pnpm', args, {
    cwd: repoRoot,
    env: { ...process.env, ...env },
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
  return { name, pid: child.pid, marker: args.join(' '), startedAt: new Date().toISOString() };
}

function printSummary(cfg, catalog) {
  const { interactive, counts, total } = summarizeOperations(catalog);
  console.log('\nMudra DEV environment URLs (DEV only — synthetic data only):');
  console.log(`  Web (Vite):         http://127.0.0.1:${cfg.webPort}`);
  console.log(`  API (dev:api):      http://127.0.0.1:${cfg.apiPort}`);
  console.log(`  Scalar DEV Docs:    http://127.0.0.1:${cfg.docsPort}/api-docs`);
  console.log(`  MySQL (Compose):    ${cfg.dbHost}:${cfg.dbPort} (volume mysql-dev preserved)`);
  console.log(`\nExecutable DEV operations (${interactive.length}/${total} total):`);
  for (const op of interactive) {
    console.log(`  [MOUNTED-DEV] ${op.method} ${op.path} (${op.id})`);
  }
  console.log(
    `Blocked in DEV proxy: controlled=${counts['controlled-composition'] ?? 0}, ` +
      `unmounted=${counts['unmounted'] ?? 0}, planned=${counts['planned'] ?? 0}`,
  );
}

function ensureDockerMysql() {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' });
  } catch {
    throw new Error('Docker daemon is not running. Start Docker Desktop or an existing local MySQL 8.4 before pnpm dev:start.');
  }
  execFileSync('docker', ['compose', 'up', '-d', '--wait', 'mysql'], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  // Read-only migration table check (never modifies schema or data).
  try {
    const out = execFileSync(
      'docker',
      [
        'compose',
        'exec',
        '-T',
        'mysql',
        'mysql',
        '--user=root',
        '-plocal-root-only',
        '--batch',
        '--skip-column-names',
        '-e',
        'SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = "mudra_dev" AND TABLE_NAME = "kysely_migration";',
      ],
      { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    if (out === '0') {
      console.log('Note: mudra_dev has no kysely_migration table yet. Run pnpm --filter @mudra/server migrate when ready.');
    }
  } catch {
    console.log('Note: unable to inspect mudra_dev migration status; verify local MySQL credentials.');
  }
}

async function cmdStart() {
  const cfg = validateDevEnvironment(process.env);
  const catalog = JSON.parse(await readFile(catalogFile, 'utf8'));
  const existing = await loadState();
  for (const [name, entry] of Object.entries(existing.services ?? {})) {
    if (verifyOwnedProcess(entry.pid, entry.marker)) {
      throw new Error(`DEV service '${name}' is already running (pid ${entry.pid}). Run pnpm dev:status or pnpm dev:stop.`);
    }
  }
  // Refuse to step on unrelated services occupying DEV ports.
  for (const [name, port] of [
    ['api', cfg.apiPort],
    ['web', cfg.webPort],
    ['docs', cfg.docsPort],
  ]) {
    if (await checkTcpPort('127.0.0.1', port)) {
      throw new Error(`Port ${port} (needed for ${name}) is already in use by another process.`);
    }
  }

  let mysqlStartedByTool = false;
  if (!(await checkTcpPort(cfg.dbHost, cfg.dbPort))) {
    ensureDockerMysql();
    mysqlStartedByTool = true;
  }

  const started = [];
  const state = { services: {}, mysqlStartedByTool, startedAt: new Date().toISOString() };
  try {
    const api = defaultSpawnService('api', ['dev:api'], {
      PORT: String(cfg.apiPort),
      DB_HOST: cfg.dbHost,
      DB_PORT: String(cfg.dbPort),
      DB_NAME: process.env.DB_NAME ?? 'mudra_dev',
      DB_USER: process.env.DB_USER ?? 'mudra_dev',
      DB_PASSWORD: process.env.DB_PASSWORD ?? 'replace-local-password',
    });
    started.push(api);
    state.services.api = api;
    if (!(await waitForPort('127.0.0.1', cfg.apiPort, 20_000))) {
      throw new Error(`API failed to listen on 127.0.0.1:${cfg.apiPort}`);
    }

    const web = defaultSpawnService('web', ['dev:web'], {
      MUDRA_API_PROXY_TARGET: `http://127.0.0.1:${cfg.apiPort}`,
    });
    started.push(web);
    state.services.web = web;
    if (!(await waitForPort('127.0.0.1', cfg.webPort, 20_000))) {
      throw new Error(`Web frontend failed to listen on 127.0.0.1:${cfg.webPort}`);
    }

    const docs = defaultSpawnService('docs', ['docs:api'], {
      MUDRA_DOCS_API_TARGET: `http://127.0.0.1:${cfg.apiPort}`,
    });
    started.push(docs);
    state.services.docs = docs;
    if (!(await waitForPort('127.0.0.1', cfg.docsPort, 60_000))) {
      throw new Error(`Scalar DEV docs failed to listen on 127.0.0.1:${cfg.docsPort}`);
    }

    await saveState(state);
    printSummary(cfg, catalog);
  } catch (error) {
    console.error('DEV startup failed; rolling back services started by this command...');
    await rollbackStarted(started);
    if (mysqlStartedByTool) {
      try {
        execFileSync('docker', ['compose', 'stop', 'mysql'], { cwd: repoRoot, stdio: 'ignore' });
      } catch {
        // Best-effort cleanup without removing volumes.
      }
    }
    throw error;
  }
}

async function cmdStop() {
  const state = await loadState();
  for (const [name, entry] of Object.entries(state.services ?? {})) {
    const outcome = stopOwnedService(entry);
    console.log(`  ${name} (pid ${entry.pid}): ${outcome}`);
  }
  if (state.mysqlStartedByTool) {
    try {
      // Uses `stop` (never `down -v`) so local mysql-dev volume data is preserved.
      execFileSync('docker', ['compose', 'stop', 'mysql'], { cwd: repoRoot, stdio: 'inherit' });
    } catch {
      console.log('  mysql: unable to stop (Docker may already be stopped)');
    }
  } else {
    console.log('  mysql: not started by dev:start; leaving untouched');
  }
  await rm(stateFile, { force: true });
}

async function cmdStatus() {
  const cfg = validateDevEnvironment(process.env);
  const catalog = JSON.parse(await readFile(catalogFile, 'utf8'));
  const state = await loadState();
  console.log('Mudra DEV environment status:');
  for (const [name, port] of [
    ['api', cfg.apiPort],
    ['web', cfg.webPort],
    ['docs', cfg.docsPort],
    ['mysql', cfg.dbPort],
  ]) {
    const entry = state.services?.[name];
    const owned = entry ? verifyOwnedProcess(entry.pid, entry.marker) : false;
    const open = await checkTcpPort(name === 'mysql' ? cfg.dbHost : '127.0.0.1', port);
    const label = owned
      ? `RUNNING (owned pid ${entry.pid}, port ${port})`
      : open
        ? `PORT_OPEN_EXTERNAL (port ${port}, not managed by dev:start)`
        : `STOPPED (port ${port})`;
    console.log(`  ${name.padEnd(6)}: ${label}`);
  }
  printSummary(cfg, catalog);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const cmd = process.argv[2];
  if (cmd === 'start') await cmdStart();
  else if (cmd === 'stop') await cmdStop();
  else if (cmd === 'status') await cmdStatus();
  else {
    console.error('Usage: node scripts/dev-env/manage.mjs <start|stop|status>');
    process.exit(2);
  }
}
