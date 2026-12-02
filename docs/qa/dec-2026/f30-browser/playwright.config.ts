import { defineConfig } from '@playwright/test';
import path from 'node:path';

const root = path.resolve(__dirname, '../../../..');
const output = process.env.F30_OUTPUT || path.join(__dirname, 'runs', process.env.F30_LABEL || 'local');
export default defineConfig({
  testDir: path.join(root, 'e2e'),
  testMatch: 'pos-concurrent-checkout.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  outputDir: path.join(output, 'artifacts'),
  reporter: [['list'], ['json', { outputFile: path.join(output, 'playwright-results.json') }]],
  use: {
    baseURL: process.env.F30_BASE_URL || 'http://127.0.0.1:4180',
    browserName: 'chromium',
    launchOptions: { executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] },
    viewport: { width: 1440, height: 1000 },
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    trace: 'on',
    screenshot: 'only-on-failure',
    video: 'off',
  },
});
