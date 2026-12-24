import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const sources = Object.freeze([
  { id: 'domain', file: 'openapi.json', title: 'Domain APIs', status: 'Mixed: health endpoints are mounted in dev:api; profile, deletion and uploads are controlled compositions; themes are unmounted; remaining operations are planned contracts.' },
  { id: 'core', file: 'auth-core.openapi.json', title: 'Core authentication', status: 'Controlled composition only (not mounted in default dev:api); consult release records for public scope.' },
  { id: 'recovery', file: 'auth-recovery.openapi.json', title: 'Recovery and verification', status: 'Controlled composition only (not mounted in default dev:api); consult release records for public scope.' },
  { id: 'google', file: 'auth-google.openapi.json', title: 'Google authentication', status: 'Controlled composition only (not mounted in default dev:api); consult release records for public scope.' },
  { id: 'configuration', file: 'runtime-configuration.openapi.yaml', title: 'Runtime configuration', status: 'Approved v0.2 contract; controlled v2 composition only, not mounted in default dev:api.' },
]);

const specRoot = new URL('../../docs/03-architecture/', import.meta.url);
const catalogUrl = new URL('./catalog.json', import.meta.url);
const port = 4174;
const maxProxyBodyBytes = 64 * 1024;
const maxProxyResponseBytes = 1024 * 1024;
const proxyTimeoutMs = 10_000;
const singletonRequestHeaders = new Set(['cookie', 'origin', 'authorization', 'x-mudra-csrf', 'content-length', 'transfer-encoding']);
const forwardedRequestHeaders = ['accept', 'content-type', 'origin', 'cookie', 'x-mudra-csrf', 'idempotency-key', 'x-request-id'];
const forwardedResponseHeaders = ['content-type', 'x-request-id', 'retry-after', 'allow', 'set-cookie'];
const httpMethods = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);
const csp = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function validateLoopbackTarget(raw) {
  if (typeof raw !== 'string' || !raw) throw new Error('Invalid local API target');
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Invalid local API target');
  }
  const loopbackHost =
    url.hostname === '127.0.0.1' ||
    url.hostname === 'localhost' ||
    url.hostname === '[::1]';
  if (
    url.protocol !== 'http:' ||
    !loopbackHost ||
    url.username ||
    url.password ||
    (url.pathname !== '/' && url.pathname !== '') ||
    url.search ||
    url.hash
  ) {
    throw new Error('DEV API docs proxy target must be a loopback http:// URL without path, query or credentials');
  }
  return url.origin;
}

function buildDevSpec(rawBytes, catalog, docsOrigin) {
  const doc = JSON.parse(rawBytes.toString('utf8'));
  const basePath = (doc.servers?.[0]?.url ?? '').replace(/\/$/, '');
  const banner = [
    'LOCAL DEV REFERENCE ONLY (API-DOC-01). Interactive requests are routed through the loopback-only proxy at ' + docsOrigin + ' and strictly restricted to [MOUNTED-DEV] operations.',
    'Do not enter production credentials, cookies, tokens or real customer data. [CONTROLLED], [UNMOUNTED] and [PLANNED] operations are blocked with 403 OPERATION_NOT_AVAILABLE.',
  ].join(' ');
  doc.info = {
    ...doc.info,
    description: banner + (doc.info?.description ? '\n\n' + doc.info.description : ''),
  };
  doc.servers = [{ url: docsOrigin + basePath, description: 'Local DEV loopback proxy (mounted-dev only)' }];
  for (const [, pathItem] of Object.entries(doc.paths ?? {})) {
    for (const [method, operation] of Object.entries(pathItem ?? {})) {
      if (!httpMethods.has(method.toLowerCase()) || !operation || typeof operation !== 'object') continue;
      const entry = catalog.operations[operation.operationId];
      if (!entry) continue;
      const meta = catalog.statuses[entry.status];
      const prefix = meta.badge + ' ';
      operation.summary = operation.summary?.startsWith(prefix)
        ? operation.summary
        : prefix + (operation.summary ?? operation.operationId);
      operation.description =
        meta.description + (operation.description ? '\n\n' + operation.description : '');
      operation['x-mudra-availability'] = entry.status;
      operation['x-mudra-interactive'] = meta.interactive;
      if (!meta.interactive) operation.servers = [];
    }
  }
  return Buffer.from(JSON.stringify(doc));
}

function renderStatusTable(sourceId, catalog) {
  const rows = Object.entries(catalog.operations)
    .filter(([, entry]) => entry.spec === sourceId)
    .sort(([, a], [, b]) => (a.path + a.method).localeCompare(b.path + b.method))
    .map(([operationId, entry]) => {
      const meta = catalog.statuses[entry.status];
      const state = meta.interactive ? 'Interactive' : 'Blocked (403)';
      return (
        '<tr><td><code>' + escapeHtml(entry.method) + '</code></td>' +
        '<td><code>' + escapeHtml(entry.path) + '</code></td>' +
        '<td><code>' + escapeHtml(operationId) + '</code></td>' +
        '<td><span class="badge badge-' + escapeHtml(entry.status) + '">' + escapeHtml(meta.label) + '</span></td>' +
        '<td>' + escapeHtml(state) + '</td></tr>'
      );
    })
    .join('');
  return (
    '<details><summary>Operation availability matrix (' + escapeHtml(sourceId) + ')</summary>' +
    '<table><thead><tr><th>Method</th><th>Path</th><th>Operation ID</th><th>Status</th><th>DEV Proxy</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table></details>'
  );
}

async function readBoundedBody(req, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error('BODY_TOO_LARGE');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readBoundedResponse(upstream, maxBytes) {
  const declared = upstream.headers.get('content-length');
  if (declared !== null) {
    const parsed = Number(declared);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
      await upstream.body?.cancel();
      throw new Error('RESPONSE_TOO_LARGE');
    }
  }
  if (!upstream.body) return Buffer.alloc(0);
  const reader = upstream.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('RESPONSE_TOO_LARGE');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

function hasDuplicateSingletonHeaders(rawHeaders) {
  const seen = new Set();
  for (let i = 0; i < rawHeaders.length; i += 2) {
    const name = (rawHeaders[i] ?? '').toLowerCase();
    if (!singletonRequestHeaders.has(name)) continue;
    if (seen.has(name)) return true;
    seen.add(name);
  }
  return false;
}

function sendJson(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

export async function documentationServer(bundlePath, options = {}) {
  const bundle = await readFile(bundlePath);
  if (!bundle.length || bundle.length > 40 * 1024 * 1024) throw new Error('Invalid Scalar bundle size');
  const devProxyTarget = options.devProxyTarget === undefined ? null : validateLoopbackTarget(options.devProxyTarget);
  const catalog = JSON.parse(await readFile(catalogUrl, 'utf8'));
  const specs = new Map(await Promise.all(sources.map(async (source) =>
    [source.id, await readFile(new URL(source.file, specRoot))])));
  // Only mounted-dev routes are allowed in production/CLI usage. The optional
  // allowlistOverride parameter is used solely by automated header-forwarding tests.
  const allowedDevProxy = new Set(
    options.allowlistOverride ??
      Object.values(catalog.operations)
        .filter((entry) => catalog.statuses[entry.status]?.interactive === true)
        .map((entry) => entry.method.toUpperCase() + ' ' + entry.path),
  );

  return createServer(async (req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'Content-Security-Policy': csp,
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'DENY',
      });
      res.end(body);
    };
    const localPort = req.socket.localPort;
    const docsOrigin = 'http://127.0.0.1:' + localPort;
    if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== '127.0.0.1:' + localPort)
      return send(403, 'text/plain; charset=utf-8', 'Loopback access only');

    let url;
    try {
      if (!req.url?.startsWith('/') || req.url.startsWith('//')) throw new Error('Invalid URL');
      url = new URL(req.url, docsOrigin);
    } catch {
      return send(400, 'text/plain; charset=utf-8', 'Invalid URL');
    }

    // DEV-only loopback proxy for explicitly allowlisted [MOUNTED-DEV] operations.
    if (devProxyTarget && url.pathname.startsWith('/api/')) {
      const requestId = randomUUID();
      if (hasDuplicateSingletonHeaders(req.rawHeaders) || req.headers['transfer-encoding'] !== undefined) {
        return sendJson(res, 400, { error: { code: 'INVALID_REQUEST', message: 'Ambiguous DEV proxy request headers', requestId } });
      }
      const originHeader = req.headers.origin;
      if (originHeader !== undefined && originHeader !== docsOrigin) {
        return sendJson(res, 403, { error: { code: 'INVALID_ORIGIN', message: 'Loopback DEV documentation origin required', requestId } });
      }
      const routeKey = req.method.toUpperCase() + ' ' + url.pathname;
      if (!allowedDevProxy.has(routeKey)) {
        return sendJson(res, 403, {
          error: {
            code: 'OPERATION_NOT_AVAILABLE',
            message: 'Operation is not mounted for interactive DEV execution in API-DOC-01.',
            requestId,
          },
        });
      }
      try {
        const headers = new Headers();
        for (const name of forwardedRequestHeaders) {
          const value = req.headers[name];
          if (typeof value === 'string') headers.set(name, value);
        }
        const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
        const body = hasBody ? await readBoundedBody(req, maxProxyBodyBytes) : undefined;
        const upstream = await fetch(devProxyTarget + url.pathname + url.search, {
          method: req.method,
          headers,
          body: hasBody ? body : undefined,
          redirect: 'manual',
          signal: AbortSignal.timeout(proxyTimeoutMs),
        });
        const responseBytes = await readBoundedResponse(upstream, maxProxyResponseBytes);
        const outHeaders = {
          'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': csp,
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
          'X-Frame-Options': 'DENY',
        };
        for (const name of forwardedResponseHeaders) {
          if (name === 'content-type') continue;
          if (name === 'set-cookie') {
            const cookies = upstream.headers.getSetCookie?.() ?? [];
            if (cookies.length > 0) outHeaders['set-cookie'] = cookies;
            continue;
          }
          const value = upstream.headers.get(name);
          if (value !== null) outHeaders[name] = value;
        }
        res.writeHead(upstream.status, outHeaders);
        res.end(responseBytes);
        return;
      } catch (error) {
        if (error instanceof Error && error.message === 'BODY_TOO_LARGE') {
          return sendJson(res, 413, { error: { code: 'REQUEST_TOO_LARGE', message: 'DEV proxy body exceeds 64 KiB limit', requestId } });
        }
        if (error instanceof Error && error.message === 'RESPONSE_TOO_LARGE') {
          return sendJson(res, 502, { error: { code: 'RESPONSE_TOO_LARGE', message: 'DEV backend response exceeds 1 MiB limit', requestId } });
        }
        return sendJson(res, 502, {
          error: {
            code: 'DEV_BACKEND_UNAVAILABLE',
            message: 'Local DEV API backend is unreachable at ' + devProxyTarget + '. Start it with pnpm dev:api.',
            requestId,
          },
        });
      }
    }

    if (req.method !== 'GET') return send(405, 'text/plain; charset=utf-8', 'GET only');
    if (url.pathname === '/api-docs/scalar.js' && !url.search)
      return send(200, 'text/javascript; charset=utf-8', bundle);
    const id = url.searchParams.get('spec') ?? 'core';
    const source = sources.find((item) => item.id === id);
    if (!source || [...url.searchParams.keys()].some((key) => key !== 'spec') ||
        url.searchParams.getAll('spec').length > 1)
      return send(404, 'text/plain; charset=utf-8', 'Unknown specification');
    if (url.pathname === '/api-docs/spec' && url.search) {
      const raw = specs.get(id);
      const isJson = source.file.endsWith('.json');
      const body = devProxyTarget && isJson ? buildDevSpec(raw, catalog, docsOrigin) : raw;
      return send(200, isJson ? 'application/json' : 'application/yaml', body);
    }
    if (url.pathname === '/api-docs/init.js') {
      const configuration = {
        url: '/api-docs/spec?spec=' + id,
        hideTestRequestButton: !devProxyTarget,
        persistAuth: false,
        telemetry: false,
        hideClientButton: true,
        hideModels: false,
      };
      return send(200, 'text/javascript; charset=utf-8',
        'Scalar.createApiReference("#reference", ' + JSON.stringify(configuration) + ');');
    }
    if (url.pathname === '/api-docs' || url.pathname === '/api-docs/') {
      const nav = sources.map((item) => '<a href="/api-docs?spec=' + item.id + '"' +
        (item.id === id ? ' aria-current="page"' : '') + '>' + escapeHtml(item.title) + '</a>').join(' · ');
      const heading = devProxyTarget
        ? 'Mudra API reference — local DEV (API-DOC-01)'
        : 'Mudra API reference — local, read-only';
      const modeNotice = devProxyTarget
        ? 'Interactive requests target ' + escapeHtml(devProxyTarget) + ' via loopback proxy for [MOUNTED-DEV] operations only. Auth/CSRF/Origin protections are preserved; [CONTROLLED], [UNMOUNTED] and [PLANNED] operations return 403 OPERATION_NOT_AVAILABLE. Use synthetic data only.'
        : 'Contracts are not proof of deployment. No API proxy or credentials.';
      const matrix = devProxyTarget ? renderStatusTable(id, catalog) : '';
      return send(200, 'text/html; charset=utf-8',
        '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Mudra API reference</title>' +
        '<style>body{margin:0;font-family:system-ui,sans-serif}header{padding:16px;border-bottom:1px solid #888}nav{line-height:2}a[aria-current]{font-weight:bold}details{margin-top:8px}table{border-collapse:collapse;font-size:13px;margin-top:8px}th,td{border:1px solid #ccc;padding:4px 8px;text-align:left}.badge{padding:1px 6px;border-radius:4px;font-size:12px;font-weight:600}.badge-mounted-dev{background:#dcfce7;color:#166534}.badge-controlled-composition{background:#fef3c7;color:#92400e}.badge-unmounted{background:#e0e7ff;color:#3730a3}.badge-planned{background:#f3f4f6;color:#374151}</style></head>' +
        '<body><header><strong>' + heading + '</strong><nav aria-label="API groups">' +
        nav + '</nav><p>' + escapeHtml(source.status) + '</p><small>' + modeNotice + '</small>' +
        matrix + '</header>' +
        '<main id="reference"></main><script src="/api-docs/scalar.js"></script><script src="/api-docs/init.js?spec=' +
        id + '"></script></body></html>');
    }
    return send(404, 'text/plain; charset=utf-8', 'Not found');
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  let bundleArg;
  let devMode = false;
  for (const arg of args) {
    if (arg === '--dev') devMode = true;
    else if (!bundleArg) bundleArg = arg;
    else throw new Error('Usage: node scripts/api-docs/server.mjs [--dev] /path/to/scalar.js');
  }
  if (!bundleArg) throw new Error('Usage: node scripts/api-docs/server.mjs [--dev] /path/to/scalar.js');
  const devProxyTarget = devMode ? (process.env.MUDRA_DOCS_API_TARGET ?? 'http://127.0.0.1:3000') : undefined;
  const rawDocsPort = process.env.MUDRA_DOCS_PORT;
  const listenPort = rawDocsPort === undefined ? port : Number(rawDocsPort);
  if (!Number.isInteger(listenPort) || listenPort < 1 || listenPort > 65535) {
    throw new Error('Invalid MUDRA_DOCS_PORT');
  }
  const server = await documentationServer(resolve(bundleArg), devProxyTarget ? { devProxyTarget } : {});
  server.listen(listenPort, '127.0.0.1', () => {
    const label = devProxyTarget ? ' (DEV proxy -> ' + devProxyTarget + ')' : ' (read-only)';
    console.log('Mudra API reference: http://127.0.0.1:' + listenPort + '/api-docs' + label);
  });
}
