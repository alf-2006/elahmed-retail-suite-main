import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'rem247-recovery.spec.ts', workers: 1,
  timeout: 60000, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4945', locale: 'ar-EG', timezoneId: 'Africa/Cairo', trace: 'retain-on-failure' },
  outputDir: '/home/ubuntu/retail-audit/remediation/247/playwright-results',
  webServer: { command: 'npx vite --mode web --host 127.0.0.1 --port 4945 --strictPort', url: 'http://127.0.0.1:4945', reuseExistingServer: false, timeout: 180000 },
});
