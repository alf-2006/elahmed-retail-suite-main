import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4765';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'cashier-acceptance.spec.ts',
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  webServer: {
    command: 'npm run build:web && npm run preview -- --host 127.0.0.1 --port 4765 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
  outputDir: 'test-results/cashier',
  reporter: 'list',
  use: {
    baseURL,
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    viewport: { width: 1440, height: 1000 },
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath: process.env.CASHIER_CHROMIUM || undefined },
  },
});
