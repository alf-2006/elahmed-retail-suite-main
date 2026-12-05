import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'backup.acceptance.spec.ts', workers: 1, timeout: 240_000, expect: { timeout: 90_000 },
  reporter: [['list'], ['json', { outputFile: '/home/ubuntu/retail-audit/round3/backup/playwright-results.json' }]],
  outputDir: '/home/ubuntu/retail-audit/round3/backup/playwright-artifacts',
  webServer: { command: 'npx vite --config vite.backup.config.mts --mode web --host 127.0.0.1 --port 4770 --strictPort', url: 'http://127.0.0.1:4770', reuseExistingServer: false, timeout: 120_000 },
  use: { baseURL: 'http://127.0.0.1:4770', trace: 'on', screenshot: 'only-on-failure', headless: true, serviceWorkers: 'block' },
});
