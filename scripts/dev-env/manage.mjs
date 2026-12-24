#!/usr/bin/env node
/**
 * DEV-ENV-01: Local development stack orchestrator (pnpm dev:start / dev:stop / dev:status).
 * Reuses existing compose.yaml (MySQL 8.4), dev:api, dev:web and docs:api (DEV Scalar).
 * Supports isolated ports/project names, exclusive start locking, process-group ownership
 * verification, incremental state persistence, and rollback without touching unrelated services.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { mkdir, open, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const repoRoot = resolve(import.meta.dirname, '../..');
const catalogFile = resolve(repoRoot, 'scripts/api-docs/catalog.json');
const serverEnvFile = resolve(repoRoot, 'apps/server/.env');

const DEFAULTS = Object.freeze({
  apiPort: 3000,
  webPort: 5173,
  docsPort: 4174,
  dbHost: '127.0.0.1',
  dbPort: 3306,
  dbName: 'mudra_dev',
});

const DB_NAME_RE = /^[A-Za-z0-9_]+$/;
const COMPOSE_PROJECT_RE = /^[a-z0-9][a-z0-9_-]*$/;

function resolveStatePaths(env = process.env) {
  const dir = env.MUDRA_DEV_STATE_DIR ? resolve(env.MUDRA_DEV_STATE_DIR) : resolve(repoRoot, '.mudra-dev');
  return {
    stateDir: dir,
    stateFile: resolve(dir, 'state.json'),
    lockFile: resolve(dir, 'start.lock'),
  };
}

function isLoopbackHost(host) {
  return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
}

function parsePort(raw, name) {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`Invalid ${name}`);
  }
  return value;
}

export function validateDevEnvironment(env = process.env) {
  for (const key of ['NODE_ENV', 'APP_ENV', 'MUDRA_ENV']) {
    if (env[key] === 'production') {
      throw new Error(`Refusing to start DEV environment with ${key}=production`);
    }
  }
  const dbHost = env.DB_HOST ?? DEFAULTS.dbHost;
  if (!isLoopbackHost(dbHost)) {
    throw new Error(`Refusing non-loopback DB_HOST in DEV environment: ${dbHost}`);
  }
  if (env.DB_TLS_CA_FILE) {
    throw new Error('Refusing hosted DB_TLS_CA_FILE configuration in DEV-ENV-01');
  }
  if (env.DATABASE_URL) {
    let parsedDb;
    try {
      parsedDb = new URL(env.DATABASE_URL);
    } catch {
      throw new Error('Refusing invalid DATABASE_URL in DEV-ENV-01');
    }
    if (!isLoopbackHost(parsedDb.hostname)) {
      throw new Error('Refusing non-loopback DATABASE_URL in DEV-ENV-01');
    }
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
  const dbName = env.DB_NAME ?? DEFAULTS.dbName;
  if (!DB_NAME_RE.test(dbName)) {
    throw new Error(`Invalid DB_NAME: ${dbName}`);
  }
  const composeProject = env.COMPOSE_PROJECT_NAME || undefined;
  if (composeProject !== undefined && !COMPOSE_PROJECT_RE.test(composeProject)) {
    throw new Error(`Invalid COMPOSE_PROJECT_NAME: ${composeProject}`);
  }
  const apiPort = parsePort(env.PORT ?? DEFAULTS.apiPort, 'PORT');
  const webPort = parsePort(env.MUDRA_WEB_PORT ?? DEFAULTS.webPort, 'MUDRA_WEB_PORT');
  const docsPort = parsePort(env.MUDRA_DOCS_PORT ?? DEFAULTS.docsPort, 'MUDRA_DOCS_PORT');
  const dbPort = parsePort(env.DB_PORT ?? DEFAULTS.dbPort, 'DB_PORT');
  const distinct = new Set([apiPort, webPort, docsPort, dbPort]);
  if (distinct.size !== 4) {
    throw new Error('DEV service ports (PORT, MUDRA_WEB_PORT, MUDRA_DOCS_PORT, DB_PORT) must be distinct');
  }
  return { apiPort, webPort, docsPort, dbHost, dbPort, dbName, composeProject };
}

export async function assertServerEnvFileSafe(envPath = serverEnvFile) {
  let content;
  try {
    content = await readFile(envPath, 'utf8');
  } catch {
    return;
  }
  // Inspect key/value boundaries without ever logging file contents or secrets.
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if ((key === 'NODE_ENV' || key === 'APP_ENV' || key === 'MUDRA_ENV') && val === 'production') {
      throw new Error(`Refusing apps/server/.env with ${key}=production`);
    }
    if (key === 'DB_TLS_CA_FILE' && val) {
      throw new Error('Refusing apps/server/.env with DB_TLS_CA_FILE configured');
    }
    if (key === 'DB_HOST' && val && !isLoopbackHost(val)) {
      throw new Error('Refusing apps/server/.env with non-loopback DB_HOST');
    }
  }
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

function defaultReadStartTime(pid) {
  try {
    return execFileSync('ps', ['-p', String(pid), '-o', 'lstart='], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

export function verifyOwnedProcess(
  pid,
  marker,
  readCommand = defaultReadCommand,
  expectedStartTime = undefined,
  readStartTime = defaultReadStartTime,
) {
  if (!isProcessAlive(pid) || !marker) return false;
  const cmd = readCommand(pid);
  if (typeof cmd !== 'string' || !cmd.includes(marker)) return false;
  if (expectedStartTime) {
    const actualStart = readStartTime(pid);
    if (actualStart !== expectedStartTime) return false;
  }
  return true;
}

export function checkTcpPort(host, port, timeoutMs = 500) {
  return new Promise((resolvePromise) => {
    const socket = createConnection({ host, port });
    const done = (openState) => {
      socket.removeAllListeners();
      socket.destroy();
      resolvePromise(openState);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

async function waitForPortOrExit(host, port, entry, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (entry && entry.exited) {
      throw new Error(`${entry.name} exited early with code ${entry.exitCode ?? 'unknown'}`);
    }
    if (await checkTcpPort(host, port, 500)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function waitForExit(pid, timeoutMs = 5_000, aliveFn = isProcessAlive) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!aliveFn(pid)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return !aliveFn(pid);
}

async function loadState(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return { services: {}, mysqlStartedByTool: false };
  }
}

async function saveState(state, path) {
  await mkdir(resolve(path, '..'), { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
}

export async function acquireStartLock(
  lockFile,
  opts = {},
) {
  const aliveFn = opts.aliveFn ?? isProcessAlive;
  const readStart = opts.readStartTime ?? defaultReadStartTime;
  await mkdir(resolve(lockFile, '..'), { recursive: true, mode: 0o700 });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const handle = await open(lockFile, 'wx', 0o600);
      const payload = {
        pid: process.pid,
        lstart: readStart(process.pid),
        startedAt: new Date().toISOString(),
      };
      await handle.writeFile(JSON.stringify(payload) + '\n');
      await handle.close();
      return async () => {
        await rm(lockFile, { force: true });
      };
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      let existing;
      try {
        existing = JSON.parse(await readFile(lockFile, 'utf8'));
      } catch {
        existing = null;
      }
      const ownerAlive = existing?.pid && aliveFn(existing.pid) &&
        (!existing.lstart || readStart(existing.pid) === existing.lstart);
      if (ownerAlive) {
        throw new Error(`Another pnpm dev:start is already in progress (pid ${existing.pid}).`);
      }
      // Lock owner is provably dead; clear stale lock once and retry.
      await rm(lockFile, { force: true });
    }
  }
  throw new Error('Unable to acquire DEV startup lock.');
}

function sendSignalToEntry(entry, signal, killFn) {
  // Detached children form their own process group (pgid === pid) so pnpm children exit too.
  const target = entry.pgid && entry.pgid === entry.pid ? -entry.pid : entry.pid;
  killFn(target, signal);
}

export async function stopOwnedService(entry, opts = {}) {
  const readCommand = opts.readCommand ?? defaultReadCommand;
  const readStartTime = opts.readStartTime ?? defaultReadStartTime;
  const aliveFn = opts.aliveFn ?? isProcessAlive;
  const killFn = opts.killFn ?? ((pid, sig) => process.kill(pid, sig));
  const waitMs = opts.waitMs ?? 5_000;
  if (!entry || !verifyOwnedProcess(entry.pid, entry.marker, readCommand, entry.lstart, readStartTime)) {
    return 'skipped-not-owned-or-stopped';
  }
  try {
    sendSignalToEntry(entry, 'SIGTERM', killFn);
  } catch (error) {
    if (error?.code === 'ESRCH') return 'already-exited';
    return 'failed';
  }
  if (opts.skipWait) return 'stopped';
  if (await waitForExit(entry.pid, waitMs, aliveFn)) return 'stopped';
  if (!verifyOwnedProcess(entry.pid, entry.marker, readCommand, entry.lstart, readStartTime)) {
    return 'stopped';
  }
  try {
    sendSignalToEntry(entry, 'SIGKILL', killFn);
  } catch (error) {
    if (error?.code === 'ESRCH') return 'stopped';
    return 'failed';
  }
  return (await waitForExit(entry.pid, 2_000, aliveFn)) ? 'stopped' : 'failed';
}

export async function rollbackStarted(started, stopFn = stopOwnedService) {
  const results = [];
  for (const entry of [...started].reverse()) {
    results.push({ name: entry.name, outcome: await stopFn(entry) });
  }
  return results;
}

function stripTransientFields(entry) {
  const { exited: _exited, exitCode: _exitCode, ...persisted } = entry;
  return persisted;
}

export function buildWebArgs(webPort) {
  return webPort === DEFAULTS.webPort
    ? ['dev:web']
    : ['dev:web', '--port', String(webPort), '--strictPort'];
}

function defaultSpawnService(name, args, env, port) {
  const child = spawn('pnpm', args, {
    cwd: repoRoot,
    env: { ...process.env, ...env },
    detached: true,
    stdio: 'ignore',
  });
  const entry = {
    name,
    pid: child.pid,
    pgid: child.pid,
    port,
    marker: args.join(' '),
    lstart: child.pid ? defaultReadStartTime(child.pid) : '',
    startedAt: new Date().toISOString(),
    exited: false,
    exitCode: null,
  };
  child.once('exit', (code) => {
    entry.exited = true;
    entry.exitCode = code;
  });
  child.unref();
  return entry;
}

function composeArgs(project, subArgs) {
  return project ? ['-p', project, ...subArgs] : subArgs;
}

function composeEnv(dbPort) {
  return { ...process.env, MUDRA_MYSQL_PORT: String(dbPort) };
}

function stopComposeMysql(project, dbPort, stdio = 'ignore') {
  // Uses `stop` (never `down -v`) so Compose mysql-dev volume data is preserved.
  execFileSync('docker', ['compose', ...composeArgs(project, ['stop', 'mysql'])], {
    cwd: repoRoot,
    env: composeEnv(dbPort),
    stdio,
  });
}

function ensureDockerMysql(cfg) {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' });
  } catch {
    throw new Error('Docker daemon is not running. Start Docker Desktop or an existing local MySQL 8.4 before pnpm dev:start.');
  }
  execFileSync('docker', ['compose', ...composeArgs(cfg.composeProject, ['up', '-d', '--wait', 'mysql'])], {
    cwd: repoRoot,
    env: composeEnv(cfg.dbPort),
    stdio: 'inherit',
  });
  // Read-only migration table check (never modifies schema or data); DB_NAME validated by DB_NAME_RE.
  try {
    const out = execFileSync(
      'docker',
      [
        'compose',
        ...composeArgs(cfg.composeProject, [
          'exec',
          '-T',
          'mysql',
          'mysql',
          '--user=root',
          '-plocal-root-only',
          '--batch',
          '--skip-column-names',
          '-e',
          `SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = '${cfg.dbName}' AND TABLE_NAME = 'kysely_migration';`,
        ]),
      ],
      { cwd: repoRoot, env: composeEnv(cfg.dbPort), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    if (out === '0') {
      console.log(`Note: ${cfg.dbName} has no kysely_migration table yet. Run pnpm --filter @mudra/server migrate when ready.`);
    }
  } catch {
    console.log(`Note: unable to inspect ${cfg.dbName} migration status; verify local MySQL credentials.`);
  }
}

function printSummary(cfg, catalog) {
  const { interactive, counts, total } = summarizeOperations(catalog);
  console.log('\nMudra DEV environment URLs (DEV only — synthetic data only):');
  console.log(`  Web (Vite):         http://127.0.0.1:${cfg.webPort}`);
  console.log(`  API (dev:api):      http://127.0.0.1:${cfg.apiPort}`);
  console.log(`  Scalar DEV Docs:    http://127.0.0.1:${cfg.docsPort}/api-docs`);
  const projectLabel = cfg.composeProject ? `project=${cfg.composeProject}, ` : '';
  console.log(`  MySQL (Compose):    ${cfg.dbHost}:${cfg.dbPort} (${projectLabel}volume mysql-dev preserved)`);
  console.log(`\nExecutable DEV operations (${interactive.length}/${total} total):`);
  for (const op of interactive) {
    console.log(`  [MOUNTED-DEV] ${op.method} ${op.path} (${op.id})`);
  }
  console.log(
    `Blocked in DEV proxy: controlled=${counts['controlled-composition'] ?? 0}, ` +
      `unmounted=${counts['unmounted'] ?? 0}, planned=${counts['planned'] ?? 0}`,
  );
}

async function cmdStart() {
  const cfg = validateDevEnvironment(process.env);
  await assertServerEnvFileSafe();
  const { stateFile, lockFile } = resolveStatePaths(process.env);
  const catalog = JSON.parse(await readFile(catalogFile, 'utf8'));
  const releaseLock = await acquireStartLock(lockFile);

  const started = [];
  let didMutate = false;
  let mysqlStartedByTool = false;
  let state = {
    services: {},
    mysqlStartedByTool: false,
    mysqlProject: cfg.composeProject ?? null,
    mysqlPort: cfg.dbPort,
    startedAt: new Date().toISOString(),
  };

  let interrupted = false;
  const onSignal = () => {
    interrupted = true;
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  try {
    const existing = await loadState(stateFile);
    for (const [name, entry] of Object.entries(existing.services ?? {})) {
      if (verifyOwnedProcess(entry.pid, entry.marker, defaultReadCommand, entry.lstart)) {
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

    if (!(await checkTcpPort(cfg.dbHost, cfg.dbPort))) {
      ensureDockerMysql(cfg);
      mysqlStartedByTool = true;
      didMutate = true;
      state.mysqlStartedByTool = true;
      await saveState(state, stateFile);
    } else {
      console.log(
        `Note: ${cfg.dbHost}:${cfg.dbPort} is already open (external MySQL). DEV-ENV-01 will not manage or stop it.`,
      );
    }

    if (interrupted) throw new Error('Startup interrupted by signal');

    const api = defaultSpawnService('api', ['dev:api'], {
      NODE_ENV: 'development',
      PORT: String(cfg.apiPort),
      DB_HOST: cfg.dbHost,
      DB_PORT: String(cfg.dbPort),
      DB_NAME: cfg.dbName,
      DB_USER: process.env.DB_USER ?? 'mudra_dev',
      DB_PASSWORD: process.env.DB_PASSWORD ?? 'replace-local-password',
    }, cfg.apiPort);
    didMutate = true;
    started.push(api);
    state.services.api = stripTransientFields(api);
    await saveState(state, stateFile);
    if (!(await waitForPortOrExit('127.0.0.1', cfg.apiPort, api, 20_000))) {
      throw new Error(`API failed to listen on 127.0.0.1:${cfg.apiPort}`);
    }
    if (interrupted) throw new Error('Startup interrupted by signal');

    const webArgs = buildWebArgs(cfg.webPort);
    const web = defaultSpawnService('web', webArgs, {
      NODE_ENV: 'development',
      MUDRA_API_PROXY_TARGET: `http://127.0.0.1:${cfg.apiPort}`,
    }, cfg.webPort);
    started.push(web);
    state.services.web = stripTransientFields(web);
    await saveState(state, stateFile);
    if (!(await waitForPortOrExit('127.0.0.1', cfg.webPort, web, 20_000))) {
      throw new Error(`Web frontend failed to listen on 127.0.0.1:${cfg.webPort}`);
    }
    if (interrupted) throw new Error('Startup interrupted by signal');

    const docs = defaultSpawnService('docs', ['docs:api'], {
      NODE_ENV: 'development',
      MUDRA_DOCS_API_TARGET: `http://127.0.0.1:${cfg.apiPort}`,
      MUDRA_DOCS_PORT: String(cfg.docsPort),
    }, cfg.docsPort);
    started.push(docs);
    state.services.docs = stripTransientFields(docs);
    await saveState(state, stateFile);
    if (!(await waitForPortOrExit('127.0.0.1', cfg.docsPort, docs, 60_000))) {
      throw new Error(`Scalar DEV docs failed to listen on 127.0.0.1:${cfg.docsPort}`);
    }

    printSummary(cfg, catalog);
  } catch (error) {
    // Only roll back or touch state.json if this invocation actually started something.
    if (didMutate) {
      console.error('DEV startup failed; rolling back services started by this command...');
      const rollbackResults = await rollbackStarted(started);
      const failedServices = {};
      for (const r of rollbackResults) {
        if (r.outcome === 'failed') failedServices[r.name] = state.services[r.name];
      }
      let mysqlStopFailed = false;
      if (mysqlStartedByTool) {
        try {
          stopComposeMysql(cfg.composeProject, cfg.dbPort);
        } catch {
          mysqlStopFailed = true;
        }
      }
      if (Object.keys(failedServices).length > 0 || mysqlStopFailed) {
        await saveState(
          { ...state, services: failedServices, mysqlStartedByTool: mysqlStopFailed },
          stateFile,
        );
      } else {
        await rm(stateFile, { force: true });
      }
    }
    throw error;
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    await releaseLock();
  }
}

async function cmdStop() {
  const { stateFile } = resolveStatePaths(process.env);
  const state = await loadState(stateFile);
  const remainingServices = {};
  for (const [name, entry] of Object.entries(state.services ?? {})) {
    const outcome = await stopOwnedService(entry);
    console.log(`  ${name} (pid ${entry.pid}): ${outcome}`);
    if (outcome === 'failed') remainingServices[name] = entry;
  }
  let mysqlStillManaged = false;
  if (state.mysqlStartedByTool) {
    try {
      stopComposeMysql(state.mysqlProject ?? undefined, state.mysqlPort ?? DEFAULTS.dbPort, 'inherit');
    } catch {
      mysqlStillManaged = true;
      console.log('  mysql: unable to stop (Docker may already be stopped)');
    }
  } else {
    console.log('  mysql: not started by dev:start; leaving untouched');
  }
  if (Object.keys(remainingServices).length > 0 || mysqlStillManaged) {
    await saveState(
      { ...state, services: remainingServices, mysqlStartedByTool: mysqlStillManaged },
      stateFile,
    );
    process.exitCode = 1;
    return;
  }
  await rm(stateFile, { force: true });
}

async function cmdStatus() {
  const cfg = validateDevEnvironment(process.env);
  const { stateFile } = resolveStatePaths(process.env);
  const catalog = JSON.parse(await readFile(catalogFile, 'utf8'));
  const state = await loadState(stateFile);
  console.log('Mudra DEV environment status:');
  for (const [name, port] of [
    ['api', cfg.apiPort],
    ['web', cfg.webPort],
    ['docs', cfg.docsPort],
    ['mysql', cfg.dbPort],
  ]) {
    const entry = state.services?.[name];
    const owned = entry
      ? verifyOwnedProcess(entry.pid, entry.marker, defaultReadCommand, entry.lstart)
      : false;
    const managedMysql =
      name === 'mysql' && state.mysqlStartedByTool === true && state.mysqlPort === port;
    const openState = await checkTcpPort(name === 'mysql' ? cfg.dbHost : '127.0.0.1', port);
    const label = owned
      ? `RUNNING (owned pid ${entry.pid}, port ${port})`
      : managedMysql && openState
        ? `RUNNING (managed Compose mysql, project=${state.mysqlProject ?? 'default'}, port ${port})`
        : openState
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
