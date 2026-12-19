// Synthetic browser transport feasibility only. No Mudra API, database, or real session.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { PDFDocument, PDFRawStream } from 'pdf-lib';

const requireWeb = createRequire(new URL('../../apps/web/package.json', import.meta.url));
const { chromium } = requireWeb('@playwright/test');
const pdfJsRoot = new URL('./node_modules/pdfjs-dist/build/', import.meta.url);
const [library, worker] = await Promise.all([
  readFile(new URL('pdf.mjs', pdfJsRoot)),
  readFile(new URL('pdf.worker.mjs', pdfJsRoot)),
]);
const document = await PDFDocument.create();
// Large, uncompressed benign content streams make HTTP ranges observable without
// using a sensitive document, attachments, fonts, JavaScript, or external resources.
for (const [width, height] of [[200, 300], [400, 500], [600, 700]]) {
  const page = document.addPage([width, height]);
  const raw = Buffer.from('q\n' + '% synthetic padding\n'.repeat(25_000) + 'Q\n');
  const stream = PDFRawStream.of(document.context.obj({ Length: raw.length }), raw);
  page.node.addContentStream(document.context.register(stream));
}
const bytes = Buffer.from(await document.save({ useObjectStreams: false }));
assert.ok(bytes.length > 1_000_000 && bytes.length < 25_000_000);
const digest = createHash('sha256').update(bytes).digest('hex');
const requests = [];
let authorized = true;
const protectedHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const server = createServer((req, res) => {
  const path = req.url;
  if (path === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html', ...protectedHeaders });
    return res.end('<!doctype html><title>Synthetic transport probe</title>');
  }
  if (path === '/pdf.mjs' || path === '/pdf.worker.mjs') {
    res.writeHead(200, { 'Content-Type': 'text/javascript', ...protectedHeaders });
    return res.end(path === '/pdf.mjs' ? library : worker);
  }
  if (path !== '/whole' && path !== '/range') {
    res.writeHead(404, protectedHeaders);
    return res.end();
  }
  const range = req.headers.range ?? null;
  const allowed = authorized && req.headers.cookie === 'probe=synthetic';
  const event = { path, range, status: allowed ? 200 : 404 };
  requests.push(event);
  if (!allowed) {
    res.writeHead(404, { ...protectedHeaders, 'Content-Length': '0' });
    return res.end();
  }
  const headers = { ...protectedHeaders, 'Content-Type': 'application/pdf' };
  if (path === '/range') {
    headers['Accept-Ranges'] = 'bytes';
    if (range) {
      const match = /^bytes=(\d+)-(\d+)$/.exec(range);
      const start = match ? Number(match[1]) : -1;
      const end = match ? Number(match[2]) : -1;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= bytes.length || end >= bytes.length) {
        event.status = 416;
        res.writeHead(416, { ...protectedHeaders, 'Content-Range': `bytes */${bytes.length}`, 'Content-Length': '0' });
        return res.end();
      }
      event.status = 206;
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${bytes.length}`, 'Content-Length': String(end - start + 1) });
      return res.end(bytes.subarray(start, end + 1));
    }
  }
  // No range advertising on the whole-file alternative. Small writes with
  // backpressure preserve the early-cancellation scenario for PDF.js URL mode.
  res.writeHead(200, { ...headers, 'Content-Length': String(bytes.length) });
  let index = 0;
  const send = () => {
    if (res.destroyed) return;
    if (index >= bytes.length) return res.end();
    const end = Math.min(index + 32_768, bytes.length);
    const ready = res.write(bytes.subarray(index, end));
    index = end;
    if (ready) setTimeout(send, 3);
    else res.once('drain', () => setTimeout(send, 3));
  };
  send();
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await context.addCookies([{ name: 'probe', value: 'synthetic', url: origin, httpOnly: true, sameSite: 'Strict' }]);
  await page.goto(origin);
  const inspect = async (path, ranges) => page.evaluate(async ({ path, ranges }) => {
    const pdfjs = await import('/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.mjs';
    const task = pdfjs.getDocument({ url: path, disableRange: !ranges, disableStream: ranges, disableAutoFetch: ranges,
      rangeChunkSize: 65_536, isEvalSupported: false, stopAtErrors: true, useSystemFonts: false });
    try {
      const pdf = await task.promise;
      const geometry = [];
      for (let index = 1; index <= pdf.numPages; index++) {
        const p = await pdf.getPage(index);
        geometry.push(p.view);
        await p.getOperatorList();
      }
      const data = await pdf.getData();
      const hash = await crypto.subtle.digest('SHA-256', data);
      return { geometry, digest: Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('') };
    } finally { await task.destroy(); }
  }, { path, ranges });
  const whole = await inspect('/whole', false);
  assert.deepEqual(whole, { geometry: [[0, 0, 200, 300], [0, 0, 400, 500], [0, 0, 600, 700]], digest });
  assert.deepEqual(requests.filter(r => r.path === '/whole'), [{ path: '/whole', range: null, status: 200 }]);
  console.info('PDF_OWNER_WHOLE_STREAM_FEASIBILITY_PASS');
  const ranged = await inspect('/range', true);
  assert.deepEqual(ranged, whole);
  assert.ok(requests.some(r => r.path === '/range' && r.range && r.status === 206));
  const check = async (path, range) => page.evaluate(async ({ path, range }) => {
    const response = await fetch(path, { headers: range ? { Range: range } : {} });
    return { status: response.status, cache: response.headers.get('cache-control'), contentRange: response.headers.get('content-range'), length: (await response.arrayBuffer()).byteLength };
  }, { path, range });
  assert.deepEqual(await check('/range', 'bytes=0-31'), { status: 206, cache: 'private, no-store', contentRange: `bytes 0-31/${bytes.length}`, length: 32 });
  assert.deepEqual(await check('/range', `bytes=${bytes.length}-${bytes.length}`), { status: 416, cache: 'private, no-store', contentRange: `bytes */${bytes.length}`, length: 0 });
  console.info('PDF_OWNER_SINGLE_RANGE_FEASIBILITY_PASS');
  authorized = false;
  for (const [path, range] of [['/whole', null], ['/range', 'bytes=0-31']]) {
    assert.deepEqual(await check(path, range), { status: 404, cache: 'private, no-store', contentRange: null, length: 0 });
  }
  authorized = true;
  await context.clearCookies();
  assert.deepEqual(await check('/whole', null), { status: 404, cache: 'private, no-store', contentRange: null, length: 0 });
  console.info('PDF_OWNER_SYNTHETIC_REAUTHORIZATION_PASS');
  console.info(`PDF_OWNER_TRANSPORT_FIXTURE bytes=${bytes.length} wholeRequests=1 rangeRequests=${requests.filter(r => r.status === 206).length}`);
  await context.close();
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
