import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { syntheticPdf } from './synthetic-pdf.mjs';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url), 'utf8'));
const scenarios = new Set(['success', 'empty', 'unauthorized', 'unavailable', 'conflict', 'validation']);
const prefix = '/api/v1';
const id = fixtures.draft.data.id;
const documentPath = prefix + '/documents/' + id;
const filePath = documentPath + '/files/' + fixtures.upload.data.file.id;
const pdf = syntheticPdf();
const routes = new Map([
  ['GET /api/auth/get-session', [200, 'session']],
  ['GET ' + prefix + '/me', [200, 'profile']],
  ['GET ' + prefix + '/config/limits', [200, 'limits']],
  ['GET ' + prefix + '/dashboard', [200, 'dashboard']],
  ['GET ' + prefix + '/documents', [200, 'list']],
  ['GET ' + documentPath, [200, 'detail']],
  ['GET ' + documentPath + '/draft', [200, 'draft']],
  ['GET ' + filePath + '/content', [200, 'pdf']],
  ['GET ' + documentPath + '/files/' + fixtures.appendUpload.data.file.id + '/content', [200, 'pdf']],
  ['POST ' + prefix + '/documents/uploads', [201, 'upload']],
  ['POST ' + documentPath + '/uploads', [201, 'appendUpload']],
  ['PUT ' + documentPath + '/draft', [200, 'draftUpdate']],
  ['PUT ' + documentPath + '/files/order', [200, 'revisionResult']],
  ['DELETE ' + filePath, [200, 'revisionResult']],
  ['DELETE ' + documentPath + '/files/' + fixtures.appendUpload.data.file.id, [200, 'revisionResult']],
  ['DELETE ' + documentPath, [202, 'deleteDraft']],
]);
const localOrigin = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::[0-9]+)?$/;
const localHost = /^(?:localhost|127\.0\.0\.1)(?::[0-9]+)?$/;
const error = (code, message, requestId) => ({ error: { code, message, requestId } });

// Static contract examples only. No product imports, providers, persistence,
// request-body parsing, business validation or mutation state.
export function createMockServer(scenario = 'success') {
  if (!scenarios.has(scenario)) throw new Error('Unknown mock scenario.');
  const server = createServer((req, res) => {
    // Discard incoming bytes, never store or interpret document or credential data.
    req.on('error', () => {});
    req.resume();
    const requestId = randomUUID();
    const send = (status, body, extra = {}) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'X-Request-Id': requestId,
        'X-Mudra-Mock': 'true',
        ...extra,
      });
      res.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    const fail = (status, code, message, extra) => send(status, error(code, message, requestId), extra);
    if (req.socket.remoteAddress !== '127.0.0.1' || !localHost.test(req.headers.host ?? '') ||
        (req.headers.origin && !localOrigin.test(req.headers.origin)) ||
        req.headers['sec-fetch-site'] === 'cross-site') {
      return fail(403, 'INVALID_ORIGIN', 'Local mock access only.');
    }
    if (req.headers.authorization || req.headers.cookie) {
      return fail(403, 'MOCK_CREDENTIALS_REFUSED', 'Use a clean browser profile without real credentials.');
    }
    let url;
    try {
      if (!req.url?.startsWith('/') || req.url.startsWith('//')) throw new Error('Invalid URL');
      url = new URL(req.url, 'http://127.0.0.1');
    } catch {
      return fail(400, 'INVALID_REQUEST', 'Invalid request.');
    }
    const route = routes.get(req.method + ' ' + url.pathname);
    if (!route) {
      const methods = [...routes.keys()].filter((key) => key.endsWith(' ' + url.pathname)).map((key) => key.split(' ')[0]);
      if (methods.length) return fail(405, 'INVALID_METHOD', 'Unsupported mock operation.', { Allow: methods.join(', ') });
      return fail(404, 'RESOURCE_UNAVAILABLE', 'Not available in this mock batch.');
    }
    const [status, fixture] = route;
    if (fixture !== 'list' && url.search) return fail(400, 'INVALID_REQUEST', 'Unexpected query.');
    if (fixture === 'session' && req.headers['x-mudra-csrf'] !== 'bootstrap') {
      return fail(403, 'CSRF_INVALID', 'Bootstrap header required.');
    }
    const write = req.method !== 'GET';
    if (write && (!req.headers.origin || req.headers['x-mudra-csrf'] !== fixtures.session.data.csrfToken)) {
      return fail(403, 'CSRF_INVALID', 'Synthetic local session proof required.');
    }
    if (scenario === 'unavailable') return fail(503, 'TEMPORARY_UNAVAILABLE', 'Synthetic unavailable response.');
    if (scenario === 'unauthorized') {
      if (fixture === 'session') return send(200, { data: null });
      return fail(401, 'AUTHENTICATION_REQUIRED', 'Synthetic unauthenticated response.');
    }
    if (write && (scenario === 'conflict' || scenario === 'validation')) {
      const sample = fixtures[scenario === 'validation' ? 'validation' : fixture === 'upload' || fixture === 'appendUpload' ? 'uploadConflict' : 'conflict'];
      return send(scenario === 'validation' ? 422 : 409, { error: { ...sample.error, requestId } });
    }
    if (!write && scenario === 'empty') {
      if (fixture === 'dashboard') return send(200, fixtures.emptyDashboard);
      if (fixture === 'list') return send(200, fixtures.emptyList);
      if (['detail', 'draft', 'pdf'].includes(fixture)) return fail(404, 'RESOURCE_UNAVAILABLE', 'Synthetic empty account.');
    }
    if (fixture === 'pdf') return send(200, pdf, { 'Content-Type': 'application/pdf', 'Content-Length': pdf.length });
    return send(status, fixtures[fixture]);
  });
  server.requestTimeout = 5000;
  server.headersTimeout = 5000;
  return server;
}

export function listenMock(server, port = 4010) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve(server.address());
    });
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const scenario = process.env.MUDRA_MOCK_SCENARIO ?? 'success';
  const server = createMockServer(scenario);
  const address = await listenMock(server);
  console.log('MUDRA STATIC CONTRACT MOCK: http://127.0.0.1:' + address.port + ' (' + scenario + ')');
}
