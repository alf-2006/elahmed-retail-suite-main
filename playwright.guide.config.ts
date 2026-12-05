import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  testMatch: 'guide.acceptance.spec.ts',
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  outputDir: '/home/ubuntu/retail-audit/round3/guide/playwright-results',
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4767',
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run build:web && npx vite preview --host 127.0.0.1 --port 4767 --strictPort',
    url: 'http://127.0.0.1:4767',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
