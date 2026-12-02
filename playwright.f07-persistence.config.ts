import { defineConfig } from '@playwright/test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { sourceFingerprint } from './docs/qa/dec-2026/f07-browser/source-fingerprint';

// All default runtime output (bundle, profile, screenshots, report) is temporary.
// F07_APP_ROOT selects baseline/candidate source without modifying either app.
const sourceRoot = path.resolve(process.env.F07_APP_ROOT || __dirname);
const output = path.resolve(process.env.F07_OUTPUT_DIR || mkdtempSync(path.join(tmpdir(), 'f07-normal-flow-')));
process.env.F07_OUTPUT_DIR = output;
process.env.F07_APP_ROOT = sourceRoot;
mkdirSync(output, { recursive: true });
const source = sourceFingerprint(sourceRoot);
process.env.F07_EXPECTED_APP_SHA256 = source.appTreeSha256;
writeFileSync(path.join(output, 'build-source.json'), JSON.stringify(source, null, 2) + '\n');
const port = Number(process.env.F07_PORT || '4847');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid local F07 port.');
const baseURL = `http://127.0.0.1:${port}`;
const bundle = path.resolve(process.env.F07_BUNDLE_DIR || path.join(output, 'bundle'));
const vite = path.join(__dirname, 'node_modules/vite/bin/vite.js');
const quote = (value: string) => JSON.stringify(value);
const build = `${quote(process.execPath)} ${quote(vite)} build --mode web --outDir ${quote(bundle)}`;
const preview = `${quote(process.execPath)} ${quote(vite)} preview --outDir ${quote(bundle)} --host 127.0.0.1 --port ${port} --strictPort`;

export default defineConfig({
  testDir: './e2e',
  testMatch: 'sales-persistence-F07.spec.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 600_000,
  expect: { timeout: 15_000 },
  outputDir: path.join(output, 'playwright'),
  reporter: 'list',
  use: { baseURL, trace: 'off', screenshot: 'off', video: 'off' },
  webServer: {
    command: process.env.F07_PREBUILT === '1' ? preview : `${build} && ${preview}`,
    cwd: sourceRoot,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
