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

test('list returns a fixed example even when query parameters change', async () => {
  await withServer('success', async (origin) => {
    for (const query of ['?scope=received', '?page=2&pageSize=25', '?search=other']) {
      assert.deepEqual(await (await fetch(origin + '/api/v1/documents' + query)).json(), fixtures.list);
    }
  });
});

test('unsupported writes, unknown routes, real credentials or external origins', async () => {
  await withServer('success', async (origin) => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const response = await fetch(origin + '/api/v1/me', { method });
      assert.equal(response.status, 405);
    }
    assert.equal((await fetch(origin + '/api/v1/documents/uploads')).status, 405);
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

const mutationExamples = [
  ['POST', '/api/v1/documents/uploads', 201, 'upload'],
  ['POST', documentPath + '/uploads', 201, 'appendUpload'],
  ['PUT', documentPath + '/draft', 200, 'draftUpdate'],
  ['PUT', documentPath + '/files/order', 200, 'revisionResult'],
  ['DELETE', documentPath + '/files/' + fixtures.upload.data.file.id, 200, 'revisionResult'],
  ['DELETE', documentPath, 202, 'deleteDraft'],
];
const mutationHeaders = (origin) => ({
  Origin: origin,
  'X-Mudra-CSRF': fixtures.session.data.csrfToken,
  'Idempotency-Key': 'synthetic-request-001',
});
test('all six mutation responses are static and never alter read fixtures', async () => {
  await withServer('success', async (origin) => {
    for (const [method, path, status, fixture] of mutationExamples) {
      const response = await fetch(origin + path, { method, headers: mutationHeaders(origin) });
      assert.equal(response.status, status);
      assert.deepEqual(await response.json(), fixtures[fixture]);
    }
    const form = new FormData();
    form.append('file', new Blob(['synthetic only'], { type: 'application/pdf' }), 'synthetic.pdf');
    const response = await fetch(origin + '/api/v1/documents/uploads', {
      method: 'POST', headers: mutationHeaders(origin), body: form,
    });
    assert.deepEqual(await response.json(), fixtures.upload);
    assert.deepEqual(await (await fetch(origin + documentPath + '/draft')).json(), fixtures.draft);
    assert.deepEqual(await (await fetch(origin + '/api/v1/documents')).json(), fixtures.list);
    assert.equal((await fetch(origin + '/api/v1/documents/uploads', { method: 'POST' })).status, 403);
  });
  await withServer('empty', async (origin) => {
    const response = await fetch(origin + '/api/v1/documents/uploads', {
      method: 'POST', headers: mutationHeaders(origin),
    });
    assert.equal(response.status, 201);
    assert.equal((await fetch(origin + documentPath)).status, 404);
    assert.deepEqual(await (await fetch(origin + '/api/v1/documents')).json(), fixtures.emptyList);
  });
});
test('mutation error scenarios are predetermined, not calculated', async () => {
  for (const [scenario, status] of [['conflict', 409], ['validation', 422], ['unauthorized', 401], ['unavailable', 503]]) {
    await withServer(scenario, async (origin) => {
      for (const [method, path] of mutationExamples) {
        const response = await fetch(origin + path, { method, headers: mutationHeaders(origin) });
        assert.equal(response.status, status);
        const body = await response.json();
        assert.equal(body.error.requestId, response.headers.get('x-request-id'));
        if (scenario === 'conflict') assert.equal(body.error.code, method === 'POST' ? 'IDEMPOTENCY_CONFLICT' : 'REVISION_CONFLICT');
        if (scenario === 'validation') assert.equal(body.error.code, 'VALIDATION_FAILED');
      }
    });
  }
});
