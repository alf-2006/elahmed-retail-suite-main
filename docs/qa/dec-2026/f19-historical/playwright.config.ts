import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '.', testMatch: 'historical-before.spec.ts', workers: 1, fullyParallel: false,
  timeout: 90000, expect: { timeout: 15000 }, reporter: 'list',
  outputDir: '../private-test-output',
  use: { baseURL: 'http://127.0.0.1:4199', browserName: 'chromium',
    launchOptions: { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] },
    viewport: { width: 1600, height: 1100 }, locale: 'ar-EG', timezoneId: 'Africa/Cairo',
    screenshot: 'off', trace: 'off', video: 'off', serviceWorkers: 'block' },
});
