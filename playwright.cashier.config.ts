import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'cashier-acceptance.spec.ts', workers: 1,
  timeout: 90000, expect: { timeout: 10000 },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 4765 --strictPort', url: 'http://127.0.0.1:4765', reuseExistingServer: false, timeout: 60000 },
  outputDir: '/home/ubuntu/retail-audit/round3/cashier/test-results',
  reporter: [['list'], ['json', { outputFile: '/home/ubuntu/retail-audit/round3/cashier/playwright.json' }]],
  use: { baseURL: 'http://127.0.0.1:4765', locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1440, height: 1000 }, trace: { mode: 'on', screenshots: false, snapshots: false, sources: true }, screenshot: 'off', launchOptions: { executablePath: '/home/ubuntu/.cache/ms-playwright/chromium-1208/chrome-linux64/chrome', args: ['--no-sandbox', '--disable-gpu'] } },
});
