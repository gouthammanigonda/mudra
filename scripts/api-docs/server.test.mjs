import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { test } from 'node:test';
import { documentationServer, sources } from './server.mjs';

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
