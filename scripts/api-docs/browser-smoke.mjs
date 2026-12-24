import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { documentationServer } from './server.mjs';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))('@playwright/test');
const bundlePath = process.argv[2];
const readOnlyServer = await documentationServer(bundlePath);
readOnlyServer.listen(0, '127.0.0.1');
await once(readOnlyServer, 'listening');
const readOnlyOrigin = 'http://127.0.0.1:' + readOnlyServer.address().port;

let liveHits = 0;
const backend = createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/api/v1/health/live') {
    liveHits++;
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ status: 'OK' }));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: { code: 'RESOURCE_UNAVAILABLE', message: 'Not found' } }));
});
backend.listen(0, '127.0.0.1');
await once(backend, 'listening');
const backendOrigin = 'http://127.0.0.1:' + backend.address().port;

const devServer = await documentationServer(bundlePath, { devProxyTarget: backendOrigin });
devServer.listen(0, '127.0.0.1');
await once(devServer, 'listening');
const devOrigin = 'http://127.0.0.1:' + devServer.address().port;

let browser;
try {
  browser = await chromium.launch({ headless: true });

  // 1. Read-only mode: all 5 specs render with zero external requests or page errors.
  const roContext = await browser.newContext({ serviceWorkers: 'block' });
  const roUnexpected = [];
  await roContext.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== readOnlyOrigin || !url.pathname.startsWith('/api-docs')) {
      roUnexpected.push(url.origin + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const roPage = await roContext.newPage();
  const roErrors = [];
  roPage.on('pageerror', (error) => roErrors.push(error.message));
  for (const [id, endpoint] of Object.entries({
    domain: '/me', core: '/sign-up/email', recovery: '/recovery/request',
    google: '/google/start', configuration: '/api/v1/config/limits',
  })) {
    const response = await roPage.goto(readOnlyOrigin + '/api-docs?spec=' + id);
    assert.equal(response.status(), 200);
    await roPage.waitForFunction((path) =>
      document.querySelector('#reference')?.innerText.includes(path), endpoint, { timeout: 30000 });
  }
  assert.deepEqual(roErrors, [], 'Scalar browser errors');
  assert.deepEqual(roUnexpected, [], 'Unexpected API or external requests');
  await roContext.close();
  console.log('API_DOCS_SCALAR_BROWSER_PASS');

  // 2. DEV interactive mode: execute actual GET /api/v1/health/live via Scalar UI -> loopback proxy -> local backend.
  const devContext = await browser.newContext({ serviceWorkers: 'block' });
  const devUnexpected = [];
  await devContext.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== devOrigin) {
      devUnexpected.push(url.origin + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const devPage = await devContext.newPage();
  const devErrors = [];
  devPage.on('pageerror', (error) => devErrors.push(error.message));
  const navResp = await devPage.goto(devOrigin + '/api-docs?spec=domain');
  assert.equal(navResp.status(), 200);
  await devPage.waitForFunction(() =>
    document.querySelector('#reference')?.innerText.includes('MOUNTED-DEV') ||
    document.querySelector('#reference')?.innerText.includes('/health/live'),
  { timeout: 30000 }).catch(async (err) => {
    console.error('DEV_ERRORS:', devErrors);
    console.error('DEV_UNEXPECTED:', devUnexpected);
    console.error('REF_TEXT_HEAD:', (await devPage.locator('#reference').innerText()).slice(0, 800));
    throw err;
  });
  // Expand /health/live inside Scalar and exercise the Test Request -> Send flow when rendered.
  const healthNav = devPage.getByText('/health/live').first();
  if (await healthNav.isVisible().catch(() => false)) {
    await healthNav.click();
  }
  const healthBadge = devPage.locator('#reference').getByText('[MOUNTED-DEV]').first();
  await healthBadge.waitFor({ timeout: 15000 });
  let executedViaButton = false;
  const testButton = devPage.getByRole('button', { name: /test request/i }).first();
  if (await testButton.isVisible({ timeout: 5000 }).catch(() => false)) {
    await testButton.click();
    const sendButton = devPage.getByRole('button', { name: /^send$/i }).first();
    if (await sendButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      await sendButton.click();
      await devPage.waitForFunction(() =>
        document.body.innerText.includes('"status": "OK"') || document.body.innerText.includes('"status":"OK"'),
      { timeout: 10000 }).catch(() => {});
      executedViaButton = liveHits > 0;
    }
  }
  const pageResult = await devPage.evaluate(async () => {
    const live = await fetch('/api/v1/health/live');
    const blocked = await fetch('/api/v1/dashboard');
    return {
      liveStatus: live.status,
      liveBody: await live.json(),
      blockedStatus: blocked.status,
      blockedBody: await blocked.json(),
    };
  });
  assert.equal(pageResult.liveStatus, 200);
  assert.deepEqual(pageResult.liveBody, { status: 'OK' });
  assert.equal(pageResult.blockedStatus, 403);
  assert.equal(pageResult.blockedBody.error.code, 'OPERATION_NOT_AVAILABLE');
  assert.ok(liveHits >= 1, 'Expected local backend health hit via DEV proxy');
  assert.deepEqual(devErrors, [], 'Scalar DEV browser errors');
  assert.deepEqual(devUnexpected, [], 'Unexpected external requests in DEV Scalar');
  await devContext.close();
  console.log('API_DOCS_DEV_HEALTH_EXECUTION_PASS button=' + executedViaButton + ' hits=' + liveHits);
} finally {
  await browser?.close();
  await new Promise((resolve) => readOnlyServer.close(resolve));
  await new Promise((resolve) => devServer.close(resolve));
  await new Promise((resolve) => backend.close(resolve));
}
