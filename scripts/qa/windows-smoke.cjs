'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { _electron } = require('@playwright/test');

function requireFromElectronEvaluate(moduleName) {
  const mainModuleRequire = process.mainModule?.require?.bind(process.mainModule);
  const evaluateRequire = mainModuleRequire || globalThis.require;
  if (typeof evaluateRequire !== 'function') {
    throw new Error(`Electron evaluate context cannot load Node module: ${moduleName}`);
  }
  return evaluateRequire(moduleName);
}

async function main() {
  assert.equal(process.platform, 'win32', 'This is a Windows runner test, not Linux emulation');
  const output = path.resolve('release-qa');
  const installers = fs.readdirSync(output).filter((name) => name.endsWith('-Setup.exe'));
  assert.equal(installers.length, 1, 'Exactly one QA NSIS installer required');
  const sandbox = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP, 'retail-qa-'));
  const installDir = path.join(sandbox, 'installed');
  assert.ok(!/\s/.test(installDir), 'NSIS /D must be last and unquoted; use a whitespace-free runner temp path');
  const installation = spawnSync(path.join(output, installers[0]), ['/S', '/currentuser', `/D=${installDir}`], {
    timeout: 180_000, windowsHide: true, stdio: 'pipe',
  });
  if (installation.error) throw installation.error;
  assert.equal(installation.status, 0, 'Silent NSIS install failed');
  const executable = path.join(installDir, 'ElAhmedRetailQA.exe');
  assert.ok(fs.existsSync(executable), 'Installer did not create the expected QA executable');
  const roaming = path.join(sandbox, 'roaming');
  const local = path.join(sandbox, 'local');
  fs.mkdirSync(roaming, { recursive: true });
  fs.mkdirSync(local, { recursive: true });
  const env = { ...process.env, APPDATA: roaming, LOCALAPPDATA: local };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.VITE_DEV_SERVER_URL;
  let electronApp;
  try {
    electronApp = await _electron.launch({ executablePath: executable, env, timeout: 90_000 });
    const window = await electronApp.firstWindow({ timeout: 90_000 });
    await window.waitForLoadState('domcontentloaded');
    await window.waitForFunction(() => document.querySelector('#root')?.children.length > 0, null, { timeout: 60_000 });
    assert.match(await window.locator('#qa-build-warning').innerText(), /QA TESTING 3\.1\.2-rc\.1.*NOT FOR SALE/);
    assert.equal(await window.evaluate(() => window.electron.ipcRenderer.invoke('ping')), 'pong');
    const userData = await window.evaluate(() => window.electron.ipcRenderer.invoke('db:getUserDataPath'));
    assert.ok(path.relative(roaming, userData) && !path.relative(roaming, userData).startsWith('..'),
      'Installed app must keep all test data inside temporary APPDATA');
    const evidence = await electronApp.evaluate(({ app }, { userData }) => {
      const nodeRequire = process.mainModule?.require?.bind(process.mainModule) || globalThis.require;
      if (typeof nodeRequire !== 'function') throw new Error('Electron evaluate context cannot load Node modules');
      const fs = nodeRequire('node:fs');
      const path = nodeRequire('node:path');
      const assert = nodeRequire('node:assert/strict');
      assert.ok(app.isPackaged);
      assert.equal(app.getVersion(), '3.1.2-rc.1');
      const Database = nodeRequire(path.join(process.resourcesPath, 'app.asar', 'node_modules', 'better-sqlite3'));
      const nativePath = path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node');
      assert.ok(fs.existsSync(nativePath), 'Native binary must be unpacked');
      // The real application already initialized and migrated this database.
      const appDb = new Database(path.join(userData, 'retail_prod.sqlite'), { readonly: true, fileMustExist: true });
      assert.equal(appDb.pragma('integrity_check', { simple: true }), 'ok');
      for (const name of ['products', 'sales', 'settings']) {
        assert.ok(appDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name));
      }
      appDb.close();
      // Independent write/transaction/close/reopen test in the *installed Electron* ABI.
      const testPath = path.join(userData, 'qa-smoke.sqlite');
      let db = new Database(testPath);
      assert.equal(db.pragma('journal_mode = WAL', { simple: true }), 'wal');
      db.exec('CREATE TABLE qa_probe (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
      db.transaction(() => db.prepare('INSERT INTO qa_probe(value) VALUES (?)').run('QA-ONLY'))();
      db.close();
      db = new Database(testPath, { readonly: true, fileMustExist: true });
      assert.equal(db.prepare('SELECT value FROM qa_probe WHERE id=1').get().value, 'QA-ONLY');
      assert.equal(db.pragma('integrity_check', { simple: true }), 'ok');
      const sqlite = db.prepare('SELECT sqlite_version() AS version').get().version;
      db.close();
      const log = fs.readFileSync(path.join(userData, 'startup.log'), 'utf8');
      for (const text of ['Database initialized', 'Data migration completed', 'IPC handlers registered', 'Main window emitted did-finish-load']) assert.ok(log.includes(text), text);
      assert.ok(!/Fatal startup error|Uncaught exception|Unhandled rejection|Renderer failed to load/.test(log));
      return {
        packaged: app.isPackaged, version: app.getVersion(), electron: process.versions.electron,
        electronNode: process.versions.node, electronABI: process.versions.modules,
        sqlite, nativeBinaryBytes: fs.statSync(nativePath).size,
        appDatabaseIntegrity: 'ok', sqliteWriteReopenIntegrity: 'ok',
        startupMigration: 'passed', rendererLoaded: true, preloadIPC: 'pong',
      };
    }, { userData });
    const lock = require('../../package-lock.json');
    assert.equal(evidence.electron, lock.packages['node_modules/electron'].version);
    fs.writeFileSync(path.join(output, 'windows-smoke.json'), JSON.stringify({
      scope: 'GitHub-hosted Windows VM smoke test ONLY; not customer field acceptance',
      sourceSHA: process.env.GITHUB_SHA, runnerOS: process.env.RUNNER_OS,
      imageOS: process.env.ImageOS, imageVersion: process.env.ImageVersion,
      silentNSISInstall: 'passed', betterSqlite3: lock.packages['node_modules/better-sqlite3'].version,
      ...evidence,
    }, null, 2) + '\n');
    console.log('QA runner smoke passed: silent NSIS install, packaged Electron, migrated DB, native SQLite write/reopen, renderer and preload IPC. NOT a customer Windows field test.');
  } finally {
    if (electronApp) await electronApp.close();
    // Runner is disposable; registry uninstall entry is also QA-specific.
    fs.rmSync(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 });
  }
}

if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });

module.exports = { requireFromElectronEvaluate };
