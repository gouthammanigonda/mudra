import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { documentationServer } from './server.mjs';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))('@playwright/test');
const server = await documentationServer(process.argv[2]);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const unexpected = [];
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || !url.pathname.startsWith('/api-docs')) {
      unexpected.push(url.origin + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const [id, endpoint] of Object.entries({
    domain: '/me', core: '/sign-up/email', recovery: '/recovery/request',
    google: '/google/start', configuration: '/api/v1/config/limits',
  })) {
    const response = await page.goto(origin + '/api-docs?spec=' + id);
    assert.equal(response.status(), 200);
    await page.waitForFunction((path) =>
      document.querySelector('#reference')?.innerText.includes(path), endpoint, { timeout: 30000 });
  }
  assert.deepEqual(errors, [], 'Scalar browser errors');
  assert.deepEqual(unexpected, [], 'Unexpected API or external requests');
  await context.close();
  console.log('API_DOCS_SCALAR_BROWSER_PASS');
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
