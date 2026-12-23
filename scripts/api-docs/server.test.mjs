import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { test } from 'node:test';
import { documentationServer, sources, validateLoopbackTarget } from './server.mjs';

test('local documentation serves only allowlisted contracts and renderer assets', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'mudra-docs-test-'));
  const bundle = join(directory, 'scalar.js');
  const fixture = '/* synthetic renderer, not Scalar */';
  await writeFile(bundle, fixture);
  const server = await documentationServer(bundle);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  });
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port;
  const page = await fetch(base + '/api-docs');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /local, read-only/);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  for (const source of sources) {
    const response = await fetch(base + '/api-docs/spec?spec=' + source.id);
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),
      await readFile(new URL('../../docs/03-architecture/' + source.file, import.meta.url)));
    const view = await fetch(base + '/api-docs?spec=' + source.id);
    assert.match(await view.text(), new RegExp('spec=' + source.id + '" aria-current="page"'));
    const init = await fetch(base + '/api-docs/init.js?spec=' + source.id);
    const js = await init.text();
    assert.match(js, /"hideTestRequestButton":true/);
    assert.match(js, /"persistAuth":false/);
    assert.match(js, /"telemetry":false/);
    assert.ok(js.includes('/api-docs/spec?spec=' + source.id));
  }
  assert.equal(await (await fetch(base + '/api-docs/scalar.js')).text(), fixture);
  for (const path of ['/api/auth/get-session', '/api/v1/health/live', '/.env',
    '/api-docs/spec?spec=unknown', '/api-docs/spec?spec=../../.env',
    '/api-docs?spec=core&spec=google', '/api-docs?proxy=https://example.com',
    '/api-docs/spec', '/api-docs/scalar.js?x=1']) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  assert.equal((await fetch(base + '/api-docs', { method: 'POST' })).status, 405);
  const wrongHost = await new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path: '/api-docs',
      headers: { Host: 'example.invalid' } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
    req.on('error', reject);
    req.end();
  });
  assert.equal(wrongHost, 403);
});

test('DEV interactive mode proxies mounted-dev routes only and blocks unavailable operations', async (t) => {
  assert.equal(validateLoopbackTarget('http://127.0.0.1:3000'), 'http://127.0.0.1:3000');
  assert.equal(validateLoopbackTarget('http://localhost:3000/'), 'http://localhost:3000');
  for (const bad of [
    'https://api.example.com',
    'http://192.168.1.5:3000',
    'http://user:pass@127.0.0.1:3000',
    'http://127.0.0.1:3000/api',
    'http://127.0.0.1:3000?x=1',
  ]) {
    assert.throws(() => validateLoopbackTarget(bad), bad);
  }

  let backendHits = 0;
  const backend = createServer((req, res) => {
    backendHits++;
    res.writeHead(200, { 'Content-Type': 'application/json', 'X-Request-Id': 'req-synthetic-1' });
    res.end(JSON.stringify({ status: 'OK', path: req.url }));
  });
  backend.listen(0, '127.0.0.1');
  await once(backend, 'listening');

  const directory = await mkdtemp(join(tmpdir(), 'mudra-docs-dev-'));
  const bundle = join(directory, 'scalar.js');
  await writeFile(bundle, '/* synthetic renderer */');
  const docs = await documentationServer(bundle, {
    devProxyTarget: 'http://127.0.0.1:' + backend.address().port,
  });
  docs.listen(0, '127.0.0.1');
  await once(docs, 'listening');
  t.after(async () => {
    await new Promise((resolve) => docs.close(resolve));
    await new Promise((resolve) => backend.close(resolve));
    await rm(directory, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + docs.address().port;

  // HTML page displays DEV mode and availability matrix for all specs including YAML.
  const html = await (await fetch(base + '/api-docs?spec=domain')).text();
  assert.match(html, /local DEV \(API-DOC-01\)/);
  assert.match(html, /Operation availability matrix/);
  assert.match(html, /Mounted \(DEV\)/);
  const cfgHtml = await (await fetch(base + '/api-docs?spec=configuration')).text();
  assert.match(cfgHtml, /getRuntimeProductLimits/);
  assert.match(cfgHtml, /Blocked \(403\)/);

  // init.js enables try-it without persisting auth or sending telemetry.
  const initJs = await (await fetch(base + '/api-docs/init.js?spec=domain')).text();
  assert.match(initJs, /"hideTestRequestButton":false/);
  assert.match(initJs, /"persistAuth":false/);
  assert.match(initJs, /"telemetry":false/);

  // JSON spec annotates availability and strips servers from unavailable operations.
  const domainSpec = await (await fetch(base + '/api-docs/spec?spec=domain')).json();
  assert.equal(domainSpec.servers[0].url, base + '/api/v1');
  assert.equal(domainSpec.paths['/health/live'].get['x-mudra-availability'], 'mounted-dev');
  assert.equal(domainSpec.paths['/health/live'].get['x-mudra-interactive'], true);
  assert.equal(domainSpec.paths['/dashboard'].get['x-mudra-availability'], 'planned');
  assert.deepEqual(domainSpec.paths['/dashboard'].get.servers, []);
  assert.equal(domainSpec.paths['/themes'].get['x-mudra-availability'], 'unmounted');
  assert.deepEqual(domainSpec.paths['/themes'].get.servers, []);

  // Mounted-dev routes proxy cleanly to the loopback backend without adding CORS headers.
  const live = await fetch(base + '/api/v1/health/live');
  assert.equal(live.status, 200);
  assert.equal(live.headers.get('access-control-allow-origin'), null);
  assert.equal(live.headers.get('x-request-id'), 'req-synthetic-1');
  assert.deepEqual(await live.json(), { status: 'OK', path: '/api/v1/health/live' });
  assert.equal(backendHits, 1);

  // Cross-origin requests to the DEV proxy are denied before reaching the backend.
  const badOrigin = await fetch(base + '/api/v1/health/live', {
    headers: { Origin: 'https://evil.example' },
  });
  assert.equal(badOrigin.status, 403);
  assert.equal((await badOrigin.json()).error.code, 'INVALID_ORIGIN');

  // Planned, controlled, unmounted and unknown routes are blocked without hitting the backend.
  for (const [method, path] of [
    ['GET', '/api/v1/dashboard'],
    ['GET', '/api/v1/me'],
    ['GET', '/api/v1/themes'],
    ['POST', '/api/auth/sign-in/email'],
    ['GET', '/api/v1/config/limits'],
    ['POST', '/api/v1/health/live'],
    ['GET', '/api/v1/unknown'],
  ]) {
    const blocked = await fetch(base + path, { method });
    assert.equal(blocked.status, 403, method + ' ' + path);
    assert.equal((await blocked.json()).error.code, 'OPERATION_NOT_AVAILABLE');
  }
  assert.equal(backendHits, 1);
});

test('empty renderer refuses startup', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mudra-docs-test-'));
  try {
    const bundle = join(directory, 'scalar.js');
    await writeFile(bundle, '');
    await assert.rejects(documentationServer(bundle), /Invalid Scalar bundle size/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
