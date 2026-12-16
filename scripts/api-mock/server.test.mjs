import { test } from 'node:test';
import { request } from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMockServer, listenMock } from './server.mjs';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url), 'utf8'));
const documentPath = '/api/v1/documents/' + fixtures.draft.data.id;
const bootstrap = { 'X-Mudra-CSRF': 'bootstrap' };

async function withServer(scenario, run) {
  const server = createMockServer(scenario);
  const address = await listenMock(server, 0);
  assert.equal(address.address, '127.0.0.1');
  try {
    await run('http://127.0.0.1:' + address.port);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test('seven read endpoints return exact synthetic fixtures', async () => {
  await withServer('success', async (origin) => {
    for (const [path, key] of [
      ['/api/auth/get-session', 'session'], ['/api/v1/me', 'profile'],
      ['/api/v1/config/limits', 'limits'], ['/api/v1/dashboard', 'dashboard'],
      ['/api/v1/documents', 'list'], [documentPath, 'detail'], [documentPath + '/draft', 'draft'],
    ]) {
      const response = await fetch(origin + path, { headers: bootstrap });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('x-mudra-mock'), 'true');
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.get('set-cookie'), null);
      assert.deepEqual(await response.json(), fixtures[key]);
    }
  });
});

test('empty, unauthenticated and unavailable are explicit scenarios', async () => {
  await withServer('empty', async (origin) => {
    assert.deepEqual((await (await fetch(origin + '/api/v1/dashboard')).json()).data.recent, []);
    assert.equal((await (await fetch(origin + '/api/v1/documents')).json()).meta.total, 0);
    assert.equal((await fetch(origin + documentPath)).status, 404);
  });
  await withServer('unauthorized', async (origin) => {
    assert.deepEqual(await (await fetch(origin + '/api/auth/get-session', { headers: bootstrap })).json(), { data: null });
    assert.equal((await fetch(origin + '/api/v1/dashboard')).status, 401);
  });
  await withServer('unavailable', async (origin) => {
    const response = await fetch(origin + '/api/v1/dashboard');
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.error.code, 'TEMPORARY_UNAVAILABLE');
    assert.equal(body.error.requestId, response.headers.get('x-request-id'));
  });
});

test('list filters, pagination and unsupported filters are explicit', async () => {
  await withServer('success', async (origin) => {
    const path = origin + '/api/v1/documents';
    assert.equal((await (await fetch(path + '?scope=received')).json()).meta.total, 0);
    assert.equal((await (await fetch(path + '?scope=owned&search=synthetic')).json()).meta.total, 1);
    assert.deepEqual(await (await fetch(path + '?page=2&pageSize=25')).json(), { data: [], meta: { page: 2, pageSize: 25, total: 1 } });
    for (const query of ['?page=0', '?page=1&page=2', '?from=2026-01-01', '?unknown=1']) {
      assert.equal((await fetch(path + query)).status, 400);
    }
  });
});

test('no writes, unknown routes, real credentials or external origins', async () => {
  await withServer('success', async (origin) => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const response = await fetch(origin + '/api/v1/me', { method });
      assert.equal(response.status, 405);
    }
    assert.equal((await fetch(origin + '/api/v1/documents/uploads')).status, 404);
    assert.equal((await fetch(origin + '/api/auth/get-session')).status, 403);
    assert.equal((await fetch(origin + '/api/v1/dashboard', { headers: { Origin: 'https://example.invalid' } })).status, 403);
    assert.equal((await fetch(origin + '/api/v1/dashboard', { headers: { Cookie: 'synthetic=refused' } })).status, 403);
    assert.equal((await fetch(origin + '/api/v1/dashboard', { headers: { Authorization: 'Bearer refused' } })).status, 403);
    // Fetch can replace the Host header; send it explicitly over HTTP.
    const status = await new Promise((resolve, reject) => {
      const req = request(origin + '/api/v1/dashboard', {
        headers: { Host: 'example.invalid' },
      }, (response) => {
        response.resume();
        response.once('end', () => resolve(response.statusCode));
        response.once('error', reject);
      });
      req.once('error', reject);
      req.end();
    });
    assert.equal(status, 403);
  });
  assert.throws(() => createMockServer('unknown'), /Unknown mock scenario/);
});

test('generated PDF bytes match draft metadata and read endpoint', async () => {
  const { syntheticPdf } = await import('./synthetic-pdf.mjs');
  const pdf = syntheticPdf();
  assert.equal(pdf.length, fixtures.draft.data.files[0].byteSize);
  assert.equal(pdf.toString('ascii', 0, 8), '%PDF-1.4');
  const content = documentPath + '/files/' + fixtures.upload.data.file.id + '/content';
  await withServer('success', async (origin) => {
    const response = await fetch(origin + content);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/pdf');
    assert.equal(response.headers.get('x-mudra-mock'), 'true');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), pdf);
  });
  await withServer('empty', async (origin) => {
    assert.equal((await fetch(origin + content)).status, 404);
  });
});

test('preparation starts empty and accepts only one synthetic first upload', async () => {
  const { syntheticPdf } = await import('./synthetic-pdf.mjs');
  const pdf = syntheticPdf();
  await withServer('preparation', async (origin) => {
    const path = origin + '/api/v1/documents/uploads';
    const content = documentPath + '/files/' + fixtures.upload.data.file.id + '/content';
    const headers = {
      Origin: origin,
      'X-Mudra-CSRF': fixtures.session.data.csrfToken,
      'Idempotency-Key': 'synthetic-upload-001',
    };
    const form = (bytes = pdf) => {
      const body = new FormData();
      body.append('file', new Blob([bytes], { type: 'application/pdf' }), 'synthetic.pdf');
      return body;
    };
    assert.equal((await fetch(origin + documentPath + '/draft')).status, 404);
    assert.equal((await fetch(origin + content)).status, 404);
    assert.equal((await (await fetch(origin + '/api/v1/documents')).json()).meta.total, 0);
    assert.equal((await fetch(path, { method: 'POST', headers, body: form(Buffer.from('not the fixture')) })).status, 422);
    assert.equal((await fetch(path, { method: 'POST', headers, body: form(Buffer.alloc(17000)) })).status, 413);
    assert.equal((await fetch(path, { method: 'POST', body: form() })).status, 403);
    assert.equal((await fetch(origin + documentPath)).status, 404);
    for (let i = 0; i < 2; i++) {
      const response = await fetch(path, { method: 'POST', headers, body: form() });
      assert.equal(response.status, 201);
      assert.deepEqual(await response.json(), fixtures.upload);
    }
    assert.equal((await fetch(path, { method: 'POST', headers: { ...headers, 'Idempotency-Key': 'synthetic-upload-002' }, body: form() })).status, 409);
    assert.deepEqual(await (await fetch(origin + documentPath + '/draft')).json(), fixtures.draft);
    assert.deepEqual(await (await fetch(origin + '/api/v1/documents')).json(), fixtures.list);
    assert.deepEqual(Buffer.from(await (await fetch(origin + content)).arrayBuffer()), pdf);
    assert.equal((await fetch(origin + documentPath + '/draft', { method: 'PUT', headers })).status, 405);
  });
  await withServer('preparation', async (origin) => {
    assert.equal((await fetch(origin + documentPath)).status, 404);
  });
});
