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

  // 2. DEV interactive mode: execute GET /api/v1/health/live strictly via Scalar UI Send button.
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
  const navResp = await devPage.goto(devOrigin + '/api-docs?spec=domain#GET/health/live');
  assert.equal(navResp.status(), 200);
  const testButton = devPage.getByRole('button', { name: /Test Request \(get \/health\/live\)/i });
  await testButton.waitFor({ timeout: 30000 }).catch(async (err) => {
    console.error('DEV_ERRORS:', devErrors);
    console.error('DEV_UNEXPECTED:', devUnexpected);
    console.error('REF_TEXT_HEAD:', (await devPage.locator('#reference').innerText()).slice(0, 800));
    throw err;
  });
  assert.equal(liveHits, 0, 'Backend must not be hit before clicking Send');
  await testButton.click();

  // Target the API client Send button (not ask-agent-scalar-send, which shares aria-label="Send").
  // Scalar concatenates button text without whitespace ("SendSend get request to ...").
  const sendButton = devPage
    .locator('button.scalar-button')
    .filter({ hasText: new RegExp(`Send get request to ${devOrigin}/api/v1/health/live`, 'i') })
    .locator('visible=true')
    .first();
  await sendButton.waitFor({ state: 'visible', timeout: 10000 });
  const [proxyResponse] = await Promise.all([
    devPage.waitForResponse(
      (res) => res.url() === devOrigin + '/api/v1/health/live' && res.request().method() === 'GET',
      { timeout: 10000 },
    ),
    sendButton.click(),
  ]);
  assert.equal(proxyResponse.status(), 200);
  assert.deepEqual(await proxyResponse.json(), { status: 'OK' });
  await devPage.waitForFunction(
    () =>
      document.body.innerText.includes('"status": "OK"') ||
      document.body.innerText.includes('"status":"OK"'),
    { timeout: 10000 },
  );
  assert.equal(liveHits, 1, 'Expected exactly one backend hit triggered by Scalar UI Send button');

  // Negative check: unavailable endpoint remains blocked locally by the DEV proxy.
  const blockedResult = await devPage.evaluate(async () => {
    const blocked = await fetch('/api/v1/dashboard');
    return { status: blocked.status, body: await blocked.json() };
  });
  assert.equal(blockedResult.status, 403);
  assert.equal(blockedResult.body.error.code, 'OPERATION_NOT_AVAILABLE');
  assert.equal(liveHits, 1, 'Blocked endpoint must not reach the backend');
  assert.deepEqual(devErrors, [], 'Scalar DEV browser errors');
  assert.deepEqual(devUnexpected, [], 'Unexpected external requests in DEV Scalar');
  await devContext.close();
  console.log('API_DOCS_DEV_HEALTH_EXECUTION_PASS via=scalar-ui-send hits=' + liveHits);
} finally {
  await browser?.close();
  await new Promise((resolve) => readOnlyServer.close(resolve));
  await new Promise((resolve) => devServer.close(resolve));
  await new Promise((resolve) => backend.close(resolve));
}
