import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/preview-browser',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5179', browserName: 'chromium' },
  webServer: {
    command: 'pnpm dev --port 5179 --strictPort',
    url: 'http://127.0.0.1:5179/preview/',
    reuseExistingServer: false,
  },
});
