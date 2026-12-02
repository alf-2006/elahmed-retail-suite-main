import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'reports.inventory-kpi.spec.ts',
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  reporter: 'list',
  outputDir: '/home/ubuntu/retail-audit/remediation/244/playwright-artifacts',
  webServer: {
    command: 'npx vite build --mode web --minify false && npx vite preview --host 127.0.0.1 --port 4944 --strictPort',
    url: 'http://127.0.0.1:4944',
    reuseExistingServer: false,
    timeout: 180_000,
  },
  use: {
    baseURL: 'http://127.0.0.1:4944',
    browserName: 'chromium',
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
