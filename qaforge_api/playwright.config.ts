import { defineConfig } from '@playwright/test';

export default defineConfig({
  timeout: 120000,         // 2 minutes per test
  expect: { timeout: 15000 },  // 15s for expect() assertions
  use: {
    headless: true,
    viewport: { width: 1280, height: 720 },
    ignoreHTTPSErrors: true,
    actionTimeout: 30000,  // 30s per action (click, fill, etc.)
    navigationTimeout: 60000, // 60s for page navigations
  },
  reporter: 'list',
});
