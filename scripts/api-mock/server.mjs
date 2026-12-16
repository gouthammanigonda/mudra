import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url), 'utf8'));
const scenarios = new Set(['success', 'empty', 'unauthorized', 'unavailable']);
const prefix = '/api/v1';
const id = fixtures.draft.data.id;
const routes = new Map([
  ['/api/auth/get-session', 'session'],
  [prefix + '/me', 'profile'],
  [prefix + '/config/limits', 'limits'],
  [prefix + '/dashboard', 'dashboard'],
  [prefix + '/documents', 'list'],
  [prefix + '/documents/' + id, 'detail'],
  [prefix + '/documents/' + id + '/draft', 'draft'],
]);
const localOrigin = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::[0-9]+)?$/;
const localHost = /^(?:localhost|127\.0\.0\.1)(?::[0-9]+)?$/;
const error = (code, message, requestId) => ({ error: { code, message, requestId } });

function listFixture(url, empty) {
  const query = url.searchParams;
  const keys = ['page', 'pageSize', 'scope', 'search', 'status', 'archive', 'sort'];
  if ([...query.keys()].some((key) => !keys.includes(key) || query.getAll(key).length !== 1)) return null;
  const rawPage = query.get('page') ?? '1';
  const page = Number(rawPage);
  const pageSize = Number(query.get('pageSize') ?? '10');
  const scope = query.get('scope') ?? 'all';
  const archive = query.get('archive') ?? 'exclude';
  const status = query.get('status');
  const search = query.get('search') ?? '';
  const sort = query.get('sort') ?? 'updatedAt:desc';
  if (!/^[1-9][0-9]*$/.test(rawPage) || !Number.isSafeInteger(page) ||
      !['10', '25', '50'].includes(query.get('pageSize') ?? '10') ||
      !['all', 'owned', 'received'].includes(scope) || !['exclude', 'only'].includes(archive) ||
      (status !== null && !['DRAFT', 'AWAITING', 'PARTIAL', 'FINALIZING', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'FINALIZATION_FAILED'].includes(status)) ||
      search.length > 120 || !['updatedAt:desc', 'updatedAt:asc', 'createdAt:desc', 'createdAt:asc', 'title:asc', 'title:desc'].includes(sort)) return null;
  const rows = empty ? [] : fixtures.list.data.filter((row) =>
    (scope === 'all' || row[scope]) && row.archived === (archive === 'only') &&
    (!status || row.status === status) && (row.title ?? '').toLowerCase().includes(search.toLowerCase()));
  return { data: rows.slice((page - 1) * pageSize, page * pageSize), meta: { page, pageSize, total: rows.length } };
}

// This process has no app/server imports, credentials, storage or provider adapters.
// Bind exclusively to IPv4 loopback; never mount it in the product backend.
export function createMockServer(scenario = 'success') {
  if (!scenarios.has(scenario)) throw new Error('Unknown mock scenario.');
  const server = createServer((req, res) => {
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
      res.end(JSON.stringify(body));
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
    if (req.method !== 'GET') {
      return fail(405, 'INVALID_METHOD', 'Read-only mock. No mutation was performed.', { Allow: 'GET' });
    }
    let url;
    try {
      if (!req.url?.startsWith('/') || req.url.startsWith('//')) throw new Error('Invalid URL');
      url = new URL(req.url, 'http://127.0.0.1');
    } catch {
      return fail(400, 'INVALID_REQUEST', 'Invalid request.');
    }
    const route = routes.get(url.pathname);
    if (!route) return fail(404, 'RESOURCE_UNAVAILABLE', 'Not available in this mock batch.');
    if (route !== 'list' && url.search) return fail(400, 'INVALID_REQUEST', 'Unexpected query.');
    if (route === 'session' && req.headers['x-mudra-csrf'] !== 'bootstrap') {
      return fail(403, 'CSRF_INVALID', 'Bootstrap header required.');
    }
    if (scenario === 'unavailable') return fail(503, 'TEMPORARY_UNAVAILABLE', 'Synthetic unavailable response.');
    if (scenario === 'unauthorized') {
      if (route === 'session') return send(200, { data: null });
      return fail(401, 'AUTHENTICATION_REQUIRED', 'Synthetic unauthenticated response.');
    }
    if (route === 'list') {
      const data = listFixture(url, scenario === 'empty');
      if (!data) return fail(400, 'INVALID_REQUEST', 'Unsupported or invalid list filter in this mock batch.');
      return send(200, data);
    }
    if (scenario === 'empty') {
      if (route === 'dashboard') return send(200, { data: { drafts: 0, active: 0, completed: 0, actionRequired: 0, recent: [] } });
      if (route === 'detail' || route === 'draft') return fail(404, 'RESOURCE_UNAVAILABLE', 'Synthetic empty account.');
    }
    return send(200, fixtures[route]);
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
  console.log('MUDRA SYNTHETIC READ-ONLY MOCK: http://127.0.0.1:' + address.port + ' (' + scenario + ')');
}
