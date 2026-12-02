import { defineConfig } from '@playwright/test';

// Local-only acceptance: no shared profile, production server or license overrides.
export default defineConfig({
  testDir: './e2e',
  testMatch: 'receipt-identity-F07.spec.ts',
  workers: 1,
  timeout: 240_000,
  expect: { timeout: 30_000 },
  outputDir: process.env.F07_OUTPUT_DIR || '/home/ubuntu/retail-audit/f07/playwright-after',
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4187',
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    launchOptions: { executablePath: process.env.F07_CHROMIUM || '/usr/bin/chromium' },
    // Keep dev-server acceptance independent of a built production SW cache.
    serviceWorkers: 'block',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npx vite --mode web --host 127.0.0.1 --port 4187 --strictPort',
    url: 'http://127.0.0.1:4187',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
