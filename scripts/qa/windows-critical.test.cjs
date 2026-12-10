'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, 'windows-critical.cjs'), 'utf8');
const workflow = fs.readFileSync(path.join(__dirname, '../../.github/workflows/windows-qa-installer.yml'), 'utf8');
const mainSource = fs.readFileSync(path.join(__dirname, '../../electron/main.ts'), 'utf8');
const ipcHandlersSource = fs.readFileSync(path.join(__dirname, '../../electron/ipcHandlers.ts'), 'utf8');

test('critical harness is a real packaged Electron harness, not SQL-only emulation', () => {
  assert.match(source, /_electron\.launch/);
  assert.match(source, /window\.electron\.ipcRenderer\.sendSync/);
  assert.match(source, /retail_prod\.sqlite/);
  assert.match(source, /better-sqlite3/);
  assert.match(source, /query\(session\.app/);
  assert.doesNotMatch(source, /INSERT INTO (sales|product_batches|damaged_items)/);
});

test('F-30 attempts both same-store guard and distinct packaged userData sessions', () => {
  assert.match(source, /F30-same-userData-second-launch/);
  assert.match(source, /same-store-primary/);
  assert.match(source, /separate-store-a/);
  assert.match(source, /separate-store-b/);
  assert.match(source, /--user-data-dir=\$\{userData\}/);
  assert.match(source, /spawnSync\(executable/);
  assert.match(source, /timeout: 60_000/);
  assert.match(source, /withTimeout\('F30-sequential-store-a-open'/);
  assert.match(source, /withTimeout\('F30-sequential-store-b-open'/);
  assert.match(source, /F30-sequential-store-open-blocked/);
  assert.match(source, /evidence\.status = 'partial'/);
  assert.match(source, /F30-sequential-store-a-open-complete/);
  assert.match(source, /F30-sequential-store-b-open-complete/);
  assert.match(source, /F30-sequential-store-a-business-complete/);
  assert.match(source, /F30-sequential-store-b-business-complete/);
  assert.match(source, /mode: 'sequential-full-kill'/);
  assert.match(source, /F30-primary-close-before-sequential/);
  assert.match(source, /requireBuildWarning = true/);
  assert.match(source, /qa-build-warning-absent/);
  assert.match(source, /finally \{\n    await forceCloseApp\(sessionB\?\.app\);/);
  assert.match(source, /await forceCloseApp\(primary\.app\);/);
  assert.match(source, /await forceCloseApp\(sessionA\.app\);/);
  assert.match(source, /runPhase\('F30-phase'/);
  assert.match(source, /runPhase\('F30-phase',[\s\S]*300_000\)/);
  assert.match(source, /runPhase\('critical-business-open'/);
  assert.match(source, /runPhase\('F24-phase'/);
  assert.match(source, /page\.waitForFunction\(\(\) => document\.readyState !== 'loading', null, \{ timeout: 60_000 \}\)/);
  assert.match(source, /async function forceCloseApp\(app\)/);
  assert.match(source, /Promise\.resolve\(onTimeout\?\.\(\)\)\.finally/);
  assert.match(source, /timeouts\.onApp\?\.\(app\)/);
  assert.match(source, /45_000, logFile,\n    \(\) => forceCloseApp\(appA\)/);
  assert.match(source, /const child = app\.process\(\);/);
  assert.match(source, /if \(child && !child\.killed\) child\.kill\(\);/);
  assert.match(source, /runStep\('F19-seed-product'/);
  assert.match(source, /runStep\('F19-seed-batch'/);
  assert.match(source, /runStep\('F19-valid-sale-renderer-reset'/);
  assert.match(source, /runStep\('F19-void-renderer-reset'/);
  assert.match(source, /await closeSession\(session\);/);
  assert.match(source, /session = await openSession\(executable, root, 'critical-business', logFile\)/);
  assert.match(source, /return session;/);
  assert.match(source, /runStep\('F19-void-ready-state'/);
  for (const marker of [
    'F19-auth-setup-detect', 'F19-auth-login-detect', 'F19-auth-login-submit',
    'F19-pos-link-visible', 'F19-pos-search-visible', 'F19-pos-category-click',
    'F19-pos-search-enter', 'F19-checkout-button-click', 'F19-invalid-tender-alert-visible',
    'F19-invalid-tender-sale-read', 'F19-valid-sale-renderer-reset', 'F19-valid-sale-read', 'F19-void-renderer-reset',
    'F19-void-ready-state', 'F19-void-ipc-preflight', 'F19-void-ipc', 'F19-return-ipc',
  ]) assert.match(source, new RegExp(`runStep\\('${marker}'`));
  assert.match(source, /QA-F30-A/);
  assert.match(source, /QA-F30-B/);
  assert.match(mainSource, /requestSingleInstanceLock/);
  assert.doesNotMatch(source, /requestSingleInstanceLock\s*=|disable.*single|bypass.*lock/i);
});

test('critical harness covers the five requested evidence waves and emits raw traces', () => {
  for (const marker of ['F24', 'F19', 'F17', 'F07', 'windows-critical-trace.log']) assert.match(source, new RegExp(marker));
  assert.match(source, /QA-F24-0001/);
  assert.match(source, /qa-critical-f24-damage/);
  assert.match(source, /بحث عن منتج — F1 للتركيز — Enter للإضافة/);
  assert.match(source, /getByTestId\('setup-password'\)/);
  assert.match(source, /getByTestId\('login-password'\)/);
  assert.match(source, /input\[autocomplete="username"\]/);
  assert.match(source, /getByRole\('link', \{ name: 'نقطة البيع' \}\)/);
  assert.match(source, /runStep\('F19-pos-search-visible'.*search\.waitFor\(\{ state: 'visible'/);
  assert.match(source, /getByRole\('tab', \{ name: \/كمبيوترات\/ \}\)/);
  assert.match(source, /المبلغ المدفوع من العميل/);
  assert.match(source, /تأكيد الدفع وإتمام البيع/);
  assert.match(source, /Imaginary tender created a sale through the packaged UI/);
  assert.match(source, /confirmationDisabled/);
  assert.match(source, /db-sync:returns:add/);
  assert.match(source, /db-sync:sales:upsert/);
  assert.match(source, /gx_license_v1/);
  assert.match(source, /historical-ACC-000001/);
});

test('F-07 emits an independent packaged SQLite raw snapshot and uploads it', () => {
  assert.match(source, /async function rawDatabaseSnapshot\(app, userData\)/);
  assert.match(source, /sqlite_master/);
  assert.match(source, /f07-raw-snapshot\.json/);
  assert.match(source, /F07-raw-database-snapshot/);
  for (const table of ['sales', 'sale_items', 'safe_transactions', 'stock_movements', 'audit_logs', 'product_batches']) {
    assert.match(source, new RegExp(`'${table}'`));
  }
  assert.match(workflow, /release-qa\/f07-raw-snapshot\.json/);
  assert.match(source, /readonly: true/);
  assert.match(source, /rowLimit: 500/);
});

test('F-19 asserts the production cash contract and one cash ledger row', () => {
  assert.match(source, /total: 100, paymentMethod: 'cash', cashAmount: null/);
  assert.match(source, /SELECT relatedId, amount FROM safe_transactions WHERE relatedId = \\?/);
  assert.match(source, /assert\.deepEqual\(rows\.tender, \[\{ relatedId: sale\.id, amount: 100 \}\]\)/);
});

test('F-19 void IPC has raw begin, before-read, after-read, and complete breadcrumbs', () => {
  assert.match(ipcHandlersSource, /db-sync:sales:upsert begin/);
  assert.match(ipcHandlersSource, /db-sync:sales:upsert before-read/);
  assert.match(ipcHandlersSource, /db-sync:sales:upsert after-read/);
  assert.match(ipcHandlersSource, /db-sync:sales:upsert complete/);
  assert.match(source, /runStep\('F19-void-ipc'/);
});

test('F-17 probes the license gate with a valid packaged sale payload', () => {
  assert.match(source, /const QA_OWNER_PASSWORD =/);
  assert.equal((source.match(/QA_OWNER_PASSWORD/g) || []).length >= 5, true);
  assert.match(source, /qa-critical-f17-product/);
  assert.match(source, /qa-critical-f17-batch/);
  assert.match(source, /getByRole\('button', \{ name: 'تأكيد الدفع وإتمام البيع' \}\)/);
  assert.match(source, /expiredUiError/);
  assert.match(source, /rollbackUiError/);
  assert.match(source, /Expired license UI error/);
  assert.match(source, /Clock rollback UI error/);
  assert.match(source, /F17-expired-license-message-visible/);
  assert.match(source, /F17-rollback-payment-step-reopen/);
  assert.match(source, /F17-rollback-license-message-visible/);
  assert.match(source, /لا يمكن إتمام البيع\|الترخيص\|ترخيص/);
  assert.match(source, /F17-auth-login-submit/);
  assert.match(source, /F17-auth-login-visible/);
  assert.match(source, /F17-auth-login-interactable-state/);
  assert.match(source, /F17-auth-login-interactable/);
  assert.match(source, /F17-pos-link-interactable-state/);
  assert.match(source, /F17-pos-link-visible/);
  assert.match(source, /F17-auth-post-submit-state/);
  assert.match(source, /F17-auth-post-submit-read/);
  assert.match(source, /F17-auth-post-submit/);
  assert.match(source, /login remained visible after submit/);
});

test('workflow runs the critical harness before manifest/upload and uploads evidence', () => {
  assert.match(workflow, /node scripts\/qa\/windows-critical\.cjs/);
  assert.match(workflow, /release-qa\/windows-critical\.json/);
  assert.match(workflow, /release-qa\/windows-critical-trace\.log/);
  assert.match(workflow, /no installer upload allowed/);
});
