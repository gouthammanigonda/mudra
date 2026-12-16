import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const sources = Object.freeze([
  { id: 'domain', file: 'openapi.json', title: 'Domain APIs', status: 'Mixed: profile and health implemented; remaining operations are design contracts unless separately verified.' },
  { id: 'core', file: 'auth-core.openapi.json', title: 'Core authentication', status: 'Identity acceptance recorded; consult the release record for public scope.' },
  { id: 'recovery', file: 'auth-recovery.openapi.json', title: 'Recovery and verification', status: 'Identity acceptance recorded; consult the release record for public scope.' },
  { id: 'google', file: 'auth-google.openapi.json', title: 'Google authentication', status: 'Identity acceptance recorded; consult the release record for public scope.' },
  { id: 'configuration', file: 'runtime-configuration.openapi.yaml', title: 'Runtime configuration', status: 'Approved v0.2 contract; staged/controlled implementation, not a public activation claim.' },
]);

const specRoot = new URL('../../docs/03-architecture/', import.meta.url);
const port = 4174;
const csp = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export async function documentationServer(bundlePath) {
  const bundle = await readFile(bundlePath);
  if (!bundle.length || bundle.length > 40 * 1024 * 1024) throw new Error('Invalid Scalar bundle size');
  const specs = new Map(await Promise.all(sources.map(async (source) =>
    [source.id, await readFile(new URL(source.file, specRoot))])));
  return createServer((req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store',
        'Content-Security-Policy': csp, 'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' });
      res.end(body);
    };
    const localPort = req.socket.localPort;
    if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== '127.0.0.1:' + localPort)
      return send(403, 'text/plain; charset=utf-8', 'Loopback access only');
    if (req.method !== 'GET') return send(405, 'text/plain; charset=utf-8', 'GET only');
    let url;
    try {
      if (!req.url?.startsWith('/') || req.url.startsWith('//')) throw new Error('Invalid URL');
      url = new URL(req.url, 'http://127.0.0.1:' + localPort);
    } catch {
      return send(400, 'text/plain; charset=utf-8', 'Invalid URL');
    }
    if (url.pathname === '/api-docs/scalar.js' && !url.search)
      return send(200, 'text/javascript; charset=utf-8', bundle);
    const id = url.searchParams.get('spec') ?? 'core';
    const source = sources.find((item) => item.id === id);
    if (!source || [...url.searchParams.keys()].some((key) => key !== 'spec') ||
        url.searchParams.getAll('spec').length > 1)
      return send(404, 'text/plain; charset=utf-8', 'Unknown specification');
    if (url.pathname === '/api-docs/spec' && url.search)
      return send(200, source.file.endsWith('.json') ? 'application/json' : 'application/yaml', specs.get(id));
    if (url.pathname === '/api-docs/init.js') {
      const configuration = { url: '/api-docs/spec?spec=' + id, hideTestRequestButton: true,
        persistAuth: false, telemetry: false, hideClientButton: true, hideModels: false };
      return send(200, 'text/javascript; charset=utf-8',
        'Scalar.createApiReference("#reference", ' + JSON.stringify(configuration) + ');');
    }
    if (url.pathname === '/api-docs' || url.pathname === '/api-docs/') {
      const nav = sources.map((item) => '<a href="/api-docs?spec=' + item.id + '"' +
        (item.id === id ? ' aria-current="page"' : '') + '>' + item.title + '</a>').join(' · ');
      return send(200, 'text/html; charset=utf-8',
        '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Mudra API reference</title>' +
        '<style>body{margin:0;font-family:system-ui,sans-serif}header{padding:16px;border-bottom:1px solid #888}nav{line-height:2}a[aria-current]{font-weight:bold}</style></head>' +
        '<body><header><strong>Mudra API reference — local, read-only</strong><nav aria-label="API groups">' +
        nav + '</nav><p>' + source.status + '</p><small>Contracts are not proof of deployment. No API proxy or credentials.</small></header>' +
        '<main id="reference"></main><script src="/api-docs/scalar.js"></script><script src="/api-docs/init.js?spec=' +
        id + '"></script></body></html>');
    }
    return send(404, 'text/plain; charset=utf-8', 'Not found');
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/api-docs/server.mjs /path/to/scalar.js');
  const server = await documentationServer(resolve(process.argv[2]));
  server.listen(port, '127.0.0.1', () => console.log('Mudra API reference: http://127.0.0.1:' + port + '/api-docs'));
}
