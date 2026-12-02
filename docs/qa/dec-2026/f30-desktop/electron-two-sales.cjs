'use strict';
// Wave #246: synthetic Linux Electron UI acceptance only. Not a Windows installer test.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const work = path.resolve(process.env.F30_DESKTOP_WORK || '/home/ubuntu/retail-dec/desktop-work');
const appDir = path.join(work, 'app');
const { _electron, expect } = require(path.join(appDir, 'node_modules/@playwright/test'));
const profile = path.join(work, 'profile');
const out = path.join(work, 'ui');
fs.mkdirSync(profile, { recursive: true });
fs.mkdirSync(out, { recursive: true });
let app;
let currentPage;
const evidence = { scope: 'Linux unpackaged Electron; isolated synthetic profile; legitimate UI flow', stages: [] };
async function snapshot(page, name) {
  fs.writeFileSync(path.join(out, `${name}.txt`), await page.locator('body').innerText());
  await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true });
}
async function main() {
  const env = { ...process.env, XDG_CONFIG_HOME: profile, HOME: profile };
  delete env.ELECTRON_RUN_AS_NODE; delete env.VITE_DEV_SERVER_URL;
  app = await _electron.launch({ executablePath: path.join(appDir, 'node_modules/electron/dist/electron'), args: [appDir, `--user-data-dir=${profile}/user-data`], env, cwd: work, timeout: 25000 });
  app.process().stdout?.on('data', data => fs.appendFileSync(path.join(work, 'electron-stdout.log'), data));
  app.process().stderr?.on('data', data => fs.appendFileSync(path.join(work, 'electron-stderr.log'), data));
  evidence.runtime = await app.evaluate(({ app, session }) => {
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_details, callback) => callback({ cancel: true }));
    return { packaged: app.isPackaged, userData: app.getPath('userData'), electron: process.versions.electron, abi: process.versions.modules };
  });
  assert.ok(evidence.runtime.userData.startsWith(profile + '/'), 'Refuse non-synthetic profile');
  const page = await app.firstWindow({ timeout: 20000 });
  currentPage = page;
  page.on('console', message => fs.appendFileSync(path.join(work, 'renderer-console.log'), message.type() + ': ' + message.text() + '\n'));
  page.on('pageerror', error => fs.appendFileSync(path.join(work, 'renderer-console.log'), error.stack + '\n'));
  page.setDefaultTimeout(12000);
  await page.waitForFunction(() => document.querySelector('#root')?.children.length > 0);
  await snapshot(page, '01-startup');
  evidence.stages.push('renderer_loaded');
  if (process.env.DESKTOP_INSPECT_ONLY === '1') return;
  await page.getByTestId('setup-password').fill('Synthetic246Only!');
  await page.getByTestId('setup-confirm').fill('Synthetic246Only!');
  await page.getByTestId('setup-submit').click();
  await expect(page.getByTestId('app-sidebar')).toBeVisible();
  evidence.stages.push('normal_first_run_setup');
  await snapshot(page, '02-authenticated');
  // Fixture preparation through the application's ordinary inventory IPC, not a sale handler.
  // No user/session/permission injection; owner was authenticated by the UI above.
  const now = new Date().toISOString();
  evidence.fixture = await page.evaluate(({ now }) => window.electron.ipcRenderer.sendSync('db-sync:products:add', {
    id: 'desktop-246-synthetic', name: 'هاتف اختبار اصطناعي 246', model: 'QA246',
    barcode: '6901234567246', source: 'mobile', category: 'mobile', condition: 'new',
    quantity: 5, oldCostPrice: 60, newCostPrice: 60, salePrice: 100, supplier: '',
    createdAt: now, updatedAt: now, notes: 'SYNTHETIC QA ONLY'
  }), { now });
  assert.ok(evidence.fixture?.id, 'Fixture inventory insert must succeed');
  await page.reload();
  await page.getByRole('link', { name: /نقطة البيع/ }).first().click();
  await expect(page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة')).toBeVisible();
  await snapshot(page, '03-pos');
  for (let i = 1; i <= 2; i++) {
    const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
    await search.fill('6901234567246'); await search.press('Enter');
    await page.getByRole('button', { name: /إتمام البيع —/ }).click();
    await page.getByLabel('المبلغ المدفوع من العميل').fill('100');
    await page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }).click();
    // Native GTK print dialog is outside the renderer DOM; cancel via a normal OS key.
    await new Promise(resolve => setTimeout(resolve, 1200));
    const windows = spawnSync('xdotool', ['search', '--name', '.*', 'getwindowname'], { encoding: 'utf8' });
    fs.writeFileSync(path.join(out, `native-windows-${i}.txt`), windows.stdout || windows.stderr || '');
    const cancel = spawnSync('xdotool', ['key', 'Escape'], { encoding: 'utf8' });
    evidence.stages.push(`native_print_escape_${i}_exit_${cancel.status}`);
    await expect(page.getByRole('region', { name: 'تمت العملية بنجاح' })).toBeVisible();
    await snapshot(page, `04-sale-${i}`);
    evidence.stages.push(`normal_ui_sale_${i}`);
    await page.getByRole('button', { name: 'بدء بيع جديد' }).click();
  }
  await page.reload();
  await expect(page.getByText('السلة فارغة')).toBeVisible();
  evidence.stages.push('renderer_reload_empty_cart');
  await snapshot(page, '05-reload');
  await app.close(); app = null;
  const verification = spawnSync('python3', [path.join(__dirname, 'verify-synthetic-sqlite.py')], { encoding: 'utf8' });
  assert.equal(verification.status, 0, verification.stderr);
  evidence.sqlite = JSON.parse(verification.stdout);
  fs.writeFileSync(path.join(work, 'sqlite-reopen-evidence.json'), verification.stdout);
  evidence.stages.push('sqlite_readonly_reopen_verified');
}
main().catch(async error => {
  evidence.error = error.stack; console.error(error); process.exitCode = 1;
  if (currentPage) { try { await snapshot(currentPage, 'failure'); } catch {} }
}).finally(async () => {
  if (app) { try { await app.close(); } catch {} }
  fs.writeFileSync(path.join(work, 'ui-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
});
