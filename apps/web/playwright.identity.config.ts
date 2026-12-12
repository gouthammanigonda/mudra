import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/identity-browser',
  workers: 1,
  timeout: 90000,
  use: {
    browserName: 'chromium',
    ignoreHTTPSErrors: true,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  webServer: {
    command:
      'pnpm --filter @mudra/server exec node --import tsx tests/integration/identity-browser-fixture.ts',
    url: 'https://127.0.0.1:3443/fixture/ready',
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
  },
});
