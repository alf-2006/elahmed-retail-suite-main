import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'pos-cash-tender.F24.spec.ts',
  workers: 1, timeout: 120_000, expect: { timeout: 15_000 }, reporter: 'list',
  outputDir: process.env.F24_OUTPUT_DIR ?? 'test-results/f24',
  use: { baseURL: 'http://127.0.0.1:4194', locale: 'ar-EG', timezoneId: 'Africa/Cairo',
    headless: true, trace: 'on', screenshot: 'only-on-failure' },
  webServer: { command: 'npx vite --mode web --host 127.0.0.1 --port 4194 --strictPort',
    url: 'http://127.0.0.1:4194', reuseExistingServer: false, timeout: 120_000 },
});
