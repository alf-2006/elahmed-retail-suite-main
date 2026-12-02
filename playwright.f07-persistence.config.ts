import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'sales-persistence-F07.spec.ts',
  workers: 1,
  fullyParallel: false,
  timeout: 600_000,
  expect: { timeout: 45_000 },
  outputDir: '/home/ubuntu/retail-audit/f07-persistence/playwright',
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4847', trace: 'off', screenshot: 'only-on-failure' },
  webServer: {
    command: 'npx vite --mode web --host 127.0.0.1 --port 4847 --strictPort',
    url: 'http://127.0.0.1:4847',
    reuseExistingServer: false,
    timeout: 90_000,
  },
});
