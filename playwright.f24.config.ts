import { defineConfig } from '@playwright/test';
import path from 'node:path';

const root = path.resolve(process.env.F24_APP_ROOT ?? process.cwd());
const port = Number(process.env.F24_PORT ?? '4194');
const baseURL = `http://127.0.0.1:${port}`;
// App tsconfig only includes src. Explicit file arguments keep this harness and
// its imported helper/config typechecked whenever this configuration is run in CI.
const quote = (value: string) => JSON.stringify(value);
const tsc = [process.execPath, path.resolve('node_modules/typescript/bin/tsc'),
  '--noEmit', '--strict', '--noUnusedLocals', '--noUnusedParameters',
  '--target', 'ES2022', '--module', 'ESNext', '--moduleResolution', 'bundler',
  '--esModuleInterop', '--skipLibCheck', '--types', 'node',
  path.resolve('e2e/pos-cash-tender.F24.spec.ts'), path.resolve('playwright.f24.config.ts')].map(quote).join(' ');
const vite = `${quote(process.execPath)} ${quote(path.join(root, 'node_modules/vite/bin/vite.js'))}`;
export default defineConfig({
  testDir: './e2e', testMatch: 'pos-cash-tender.F24.spec.ts',
  workers: 1, retries: 0, timeout: 120_000, expect: { timeout: 15_000 }, reporter: 'list',
  outputDir: process.env.F24_OUTPUT_DIR ?? 'test-results/f24',
  use: { baseURL, locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1440, height: 1000 },
    headless: true, serviceWorkers: 'block', trace: 'off', screenshot: 'off', video: 'off',
    launchOptions: process.env.F24_CHROMIUM_PATH ? { executablePath: process.env.F24_CHROMIUM_PATH } : undefined },
  webServer: {
    command: `${tsc} && ${process.env.F24_SKIP_BUILD === '1' ? '' : 'npm run build:web && '}${vite} preview --host 127.0.0.1 --port ${port} --strictPort`,
    cwd: root, url: baseURL, reuseExistingServer: false, timeout: 300_000,
  },
});
