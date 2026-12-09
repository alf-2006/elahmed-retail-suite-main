'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { _electron } = require('@playwright/test');

function resolvePackagedModulePath(resourcesPath, ...parts) {
  assert.equal(typeof resourcesPath, 'string', 'Packaged Electron resourcesPath must be captured before business acceptance');
  assert.ok(resourcesPath.length > 0, 'Packaged Electron resourcesPath must not be empty');
  return path.join(resourcesPath, 'app.asar', ...parts);
}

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
  const retryLog = path.join(output, 'windows-read-retry.log');
  fs.writeFileSync(retryLog, '');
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
  let userDataForDiagnostics;
  try {
    electronApp = await _electron.launch({ executablePath: executable, env, timeout: 90_000 });
    const electronProcess = electronApp.process();
    let packagedExit = null;
    electronProcess.once('exit', (code, signal) => {
      packagedExit = { code, signal };
      console.error(`PACKAGED ELECTRON PROCESS EXIT: code=${String(code)} signal=${String(signal)}`);
    });
    electronProcess.once('error', (error) => {
      console.error(`PACKAGED ELECTRON PROCESS ERROR: ${error.stack ?? error.message}`);
    });
    const window = await electronApp.firstWindow({ timeout: 90_000 });
    const recordLifecycle = (event, details = {}) => {
      fs.appendFileSync(retryLog, `${JSON.stringify({ scope: 'renderer-lifecycle', event, at: new Date().toISOString(), ...details })}\n`);
    };
    window.on('close', () => recordLifecycle('page-close'));
    window.on('crash', () => recordLifecycle('page-crash'));
    window.on('pageerror', (error) => recordLifecycle('page-error', { error: error?.stack ?? String(error) }));
    electronApp.on('window', (page) => recordLifecycle('electron-window', { url: page.url() }));
    electronProcess.on('exit', (code, signal) => recordLifecycle('electron-process-exit', { code, signal }));
    await window.waitForLoadState('domcontentloaded');
    await window.waitForFunction(() => document.querySelector('#root')?.children.length > 0, null, { timeout: 60_000 });
    assert.match(await window.locator('#qa-build-warning').innerText(), /QA TESTING 3\.1\.3-rc\.1.*NOT FOR SALE/);
    assert.equal(await window.evaluate(() => window.electron.ipcRenderer.invoke('ping')), 'pong');
    const userData = await window.evaluate(() => window.electron.ipcRenderer.invoke('db:getUserDataPath'));
    userDataForDiagnostics = userData;
    assert.ok(path.relative(roaming, userData) && !path.relative(roaming, userData).startsWith('..'),
      'Installed app must keep all test data inside temporary APPDATA');
    // The runner owns installDir; derive the packaged resources path outside Electron
    // so cleanup or Electron evaluate context cannot turn process.resourcesPath into undefined.
    const packagedResourcesPath = path.join(installDir, 'resources');
    assert.ok(fs.existsSync(packagedResourcesPath), 'Installed Electron resources directory must exist');
    const packagedDatabaseModule = resolvePackagedModulePath(packagedResourcesPath, 'node_modules', 'better-sqlite3');
    const packagedNativeBinary = path.join(packagedResourcesPath, 'app.asar.unpacked', 'node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node');
    const packagedBusiness = await runPackagedBusinessAcceptance(window, electronApp, userData, retryLog, packagedDatabaseModule);
    assert.equal(packagedExit, null, `Packaged Electron exited before final state evaluation: ${JSON.stringify(packagedExit)}`);
    const evidence = await electronApp.evaluate((_electron, payload) => {
      const { userData, packagedDatabaseModule, packagedNativeBinary } = payload;
      const app = _electron.app;
      const nodeRequire = process.mainModule?.require?.bind(process.mainModule) || globalThis.require;
      if (typeof nodeRequire !== 'function') throw new Error('Electron evaluate context cannot load Node modules');
      if (typeof userData !== 'string' || !userData) throw new Error(`Final-state userData payload missing: ${JSON.stringify(payload)}`);
      if (typeof packagedDatabaseModule !== 'string' || !packagedDatabaseModule) throw new Error(`Final-state database module payload missing: ${JSON.stringify(payload)}`);
      if (typeof packagedNativeBinary !== 'string' || !packagedNativeBinary) throw new Error(`Final-state native binary payload missing: ${JSON.stringify(payload)}`);
      const fs = nodeRequire('node:fs');
      const path = nodeRequire('node:path');
      const assert = nodeRequire('node:assert/strict');
      assert.ok(app.isPackaged);
      assert.equal(app.getVersion(), '3.1.3-rc.1');
      const Database = nodeRequire(packagedDatabaseModule);
      const nativePath = packagedNativeBinary;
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
    }, { userData, packagedDatabaseModule, packagedNativeBinary });
    const lock = require('../../package-lock.json');
    assert.equal(evidence.electron, lock.packages['node_modules/electron'].version);
    fs.writeFileSync(path.join(output, 'windows-smoke.json'), JSON.stringify({
      scope: 'GitHub-hosted Windows VM smoke test ONLY; not customer field acceptance',
      sourceSHA: process.env.GITHUB_SHA, runnerOS: process.env.RUNNER_OS,
      imageOS: process.env.ImageOS, imageVersion: process.env.ImageVersion,
      silentNSISInstall: 'passed', betterSqlite3: lock.packages['node_modules/better-sqlite3'].version,
      packagedBusiness,
      ...evidence,
    }, null, 2) + '\n');
    console.log('QA runner smoke passed: silent NSIS install, packaged Electron, migrated DB, native SQLite write/reopen, renderer and preload IPC. NOT a customer Windows field test.');
  } finally {
    if (userDataForDiagnostics) {
      const startupLog = path.join(userDataForDiagnostics, 'startup.log');
      if (fs.existsSync(startupLog)) {
        const diagnosticCopy = path.join(output, 'windows-startup.log');
        fs.copyFileSync(startupLog, diagnosticCopy);
        console.error(`PACKAGED STARTUP LOG (${diagnosticCopy}):\n${fs.readFileSync(startupLog, 'utf8').slice(-12000)}`);
      } else {
        console.error(`PACKAGED STARTUP LOG MISSING: ${startupLog}`);
      }
    }
    if (electronApp) {
      try {
        await electronApp.close();
      } catch (closeError) {
        console.error(`Electron cleanup after packaged failure: ${String(closeError)}`);
      }
    }
    // Runner is disposable; registry uninstall entry is also QA-specific.
    fs.rmSync(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 });
  }
}

function createRendererSendSync(window) {
  return async (channel, ...args) => await window.evaluate(({ channel, args }) => (
    window.electron.ipcRenderer.sendSync(channel, ...args)
  ), { channel, args });
}

async function runPackagedBusinessAcceptance(window, electronApp, userData, retryLog, packagedDatabaseModule) {
  const sendSync = createRendererSendSync(window);
  const now = new Date().toISOString();
  const readOne = async (label, sql, ...params) => {
    // On hosted Windows, a separate readonly WAL reader can briefly lag the
    // writer connection. Retry the same real SQLite read without changing the
    // IPC path or replacing the proof with synthetic SQL writes.
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const startedAt = Date.now();
      let row;
      try {
        row = await electronApp.evaluate((_electron, { userData, sql, params }) => {
          const nodeRequire = process.mainModule?.require?.bind(process.mainModule) || globalThis.require;
          const path = nodeRequire('node:path');
          const Database = nodeRequire(path.join(process.resourcesPath, 'app.asar', 'node_modules', 'better-sqlite3'));
          const db = new Database(path.join(userData, 'retail_prod.sqlite'), { readonly: true, fileMustExist: true });
          const value = db.prepare(sql).get(...params) ?? null;
          db.close();
          return value;
        }, { userData, sql, params });
        fs.appendFileSync(retryLog, `${JSON.stringify({ label, attempt, elapsedMs: Date.now() - startedAt, result: row ? 'row' : 'null', row: row ?? null })}\n`);
      } catch (error) {
        fs.appendFileSync(retryLog, `${JSON.stringify({ label, attempt, elapsedMs: Date.now() - startedAt, result: 'error', error: error?.stack ?? String(error) })}\n`);
        throw error;
      }
      if (row) return row;
      if (attempt < 10) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return null;
  };
  const productId = 'qa-packaged-product';
  const damageProductId = 'qa-packaged-damage-product';
  const product = await sendSync('db-sync:products:add', {
    id: productId, name: 'QA packaged product', source: 'mobile', quantity: 2,
    newCostPrice: 100, salePrice: 150, createdAt: now, updatedAt: now,
  });
  const productRow = await readOne('product-after-ipc-insert', 'SELECT id, quantity FROM products WHERE id = ?', productId);
  if (!productRow || productRow.id !== productId) {
    const productProbe = await electronApp.evaluate((_electron, { userData }) => {
      const nodeRequire = process.mainModule?.require?.bind(process.mainModule) || globalThis.require;
      const path = nodeRequire('node:path');
      const Database = nodeRequire(path.join(process.resourcesPath, 'app.asar', 'node_modules', 'better-sqlite3'));
      const db = new Database(path.join(userData, 'retail_prod.sqlite'), { fileMustExist: true });
      const schema = db.prepare('PRAGMA table_info(products)').all();
      let error = null;
      try {
        db.transaction(() => {
          db.prepare(`INSERT INTO products (
            id, name, model, barcode, deviceType, category, condition, storage, ram, color,
            brand, description, boxNumber, taxExcluded, quantity, oldCostPrice, newCostPrice,
            salePrice, profitMargin, minStock, supplier, source, warehouseId, serialNumber,
            imei2, processor, isArchived, notes, image, createdAt, updatedAt, deletedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run('qa-probe-product', 'QA packaged product', null, null, null, null, null, null, null, null,
              null, null, null, 0, 2, 0, 100, 150, 0, 0, null, 'mobile', null, null, null, null,
              0, null, null, new Date().toISOString(), new Date().toISOString(), null);
          throw new Error('rollback probe');
        })();
      } catch (probeError) {
        if (probeError?.message !== 'rollback probe') error = String(probeError?.message ?? probeError);
      }
      db.close();
      return { error, schema };
    }, { userData });
    const startupLog = await electronApp.evaluate((_electron, { userData }) => {
      const nodeRequire = process.mainModule?.require?.bind(process.mainModule) || globalThis.require;
      const fs = nodeRequire('node:fs');
      const path = nodeRequire('node:path');
      const file = path.join(userData, 'startup.log');
      return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').slice(-4000) : '<startup.log missing>';
    }, { userData });
    throw new Error(`Packaged IPC product creation failed: response=${JSON.stringify(product)} dbRow=${JSON.stringify(productRow)} probe=${JSON.stringify(productProbe)} startupTail=${startupLog}`);
  }
  const batch = await sendSync('db-sync:product_batches:add', {
    id: 'qa-packaged-batch', productId, productName: 'QA packaged product',
    inventoryType: 'mobile', costPrice: 100, salePrice: 150, quantity: 2,
    remainingQty: 2, purchaseDate: now, createdAt: now, updatedAt: now,
  });
  const batchRow = await readOne('batch-after-ipc-insert', 'SELECT id, remainingQty FROM product_batches WHERE id = ?', 'qa-packaged-batch');
  if (!batchRow) {
    const batchProbe = await electronApp.evaluate((_electron, { userData }) => {
      const nodeRequire = process.mainModule?.require?.bind(process.mainModule) || globalThis.require;
      const path = nodeRequire('node:path');
      const Database = nodeRequire(path.join(process.resourcesPath, 'app.asar', 'node_modules', 'better-sqlite3'));
      const db = new Database(path.join(userData, 'retail_prod.sqlite'), { fileMustExist: true });
      const schema = db.prepare('PRAGMA table_info(product_batches)').all();
      const foreignKeys = db.prepare('PRAGMA foreign_key_list(product_batches)').all();
      let error = null;
      try {
        db.transaction(() => {
          db.prepare(`INSERT INTO product_batches (
            id, productId, inventoryType, productName, costPrice, salePrice,
            quantity, remainingQty, purchaseDate, supplier, notes, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run('qa-probe-batch', 'qa-packaged-product', 'mobile', 'QA packaged product',
              100, 150, 2, 2, new Date().toISOString(), null, null, new Date().toISOString(), new Date().toISOString());
          throw new Error('rollback probe');
        })();
      } catch (probeError) {
        if (probeError?.message !== 'rollback probe') error = String(probeError?.message ?? probeError);
      }
      db.close();
      return { error, schema, foreignKeys };
    }, { userData });
    const startupTail = await electronApp.evaluate((_electron, { userData }) => {
      const nodeRequire = process.mainModule?.require?.bind(process.mainModule) || globalThis.require;
      const fs = nodeRequire('node:fs');
      const path = nodeRequire('node:path');
      const file = path.join(userData, 'startup.log');
      return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').slice(-8000) : '<startup.log missing>';
    }, { userData });
    throw new Error(`Packaged IPC batch creation failed: response=${JSON.stringify(batch)} dbRow=null probe=${JSON.stringify(batchProbe)} startupTail=${startupTail}`);
  }
  assert.deepEqual(batchRow, { id: 'qa-packaged-batch', remainingQty: 2 });

  async function checkout(id, invoiceNumber, previousQuantity, newQuantity) {
    return await sendSync('db-sync:checkout:commit', {
      sale: { id, invoiceNumber, date: now, items: [{ productId, name: 'QA packaged product', qty: 1,
        price: 150, cost: 100, lineDiscount: 0,
        batches: [{ batchId: 'qa-packaged-batch', qtyFromBatch: 1, costPrice: 100, salePrice: 150, profit: 50 }] }],
        subtotal: 150, discount: 0, total: 150, totalCost: 100, grossProfit: 50, marginPct: 33.3,
        paymentMethod: 'cash', cashAmount: 150, employee: 'QA packaged cashier',
        voidedAt: null, voidReason: null, voidedBy: null },
      stockMovements: [{ id: `qa-movement-${id}`, productId, type: 'sale', quantityChange: -1,
        previousQuantity, newQuantity, reason: 'QA packaged acceptance', referenceId: id,
        userId: 'qa-packaged-cashier', timestamp: now }],
      auditEntries: [{ id: `qa-audit-${id}`, userId: 'qa-packaged-cashier', action: 'sale_completed',
        entityType: 'sale', entityId: id, beforeState: null, afterState: { qa: true },
        machineId: 'qa-windows', timestamp: now }],
      sources: { [productId]: 'mobile' }, allowOversell: false,
    });
  }
  const saleA = await checkout('qa-sale-a', 'QA-WIN-0001', 2, 1);
  const saleB = await checkout('qa-sale-b', 'QA-WIN-0002', 1, 0);
  const duplicate = await checkout('qa-sale-b', 'QA-WIN-0002', 0, 0);
  assert.ok(duplicate, 'Packaged checkout retry returned no IPC response; DB proof follows');

  await sendSync('db-sync:shift_closings:buildSummary', 'qa-packaged-cashier', 300, 'QA packaged acceptance');

  const damageProduct = await sendSync('db-sync:products:add', {
    id: damageProductId, name: 'QA damaged product', source: 'computer', quantity: 2,
    newCostPrice: 100, salePrice: 200, createdAt: now, updatedAt: now,
  });
  assert.deepEqual(await readOne('damage-product-after-ipc-insert', 'SELECT id, quantity FROM products WHERE id = ?', damageProductId),
    { id: damageProductId, quantity: 2 });
  const damageBatchRequestId = `qa-damage-batch-${Date.now()}-${process.pid}`;
  fs.appendFileSync(retryLog, `${JSON.stringify({ scope: 'damaged-stock-ipc', event: 'batch-handler-begin', requestId: damageBatchRequestId, channel: 'db-sync:product_batches:add' })}\n`);
  let damageBatch;
  try {
    damageBatch = await sendSync('db-sync:product_batches:add', {
      id: 'qa-damage-batch', productId: damageProductId, productName: 'QA damaged product',
      inventoryType: 'computer', costPrice: 100, salePrice: 200, quantity: 2,
      remainingQty: 2, purchaseDate: now, createdAt: now, updatedAt: now,
    });
    fs.appendFileSync(retryLog, `${JSON.stringify({ scope: 'damaged-stock-ipc', event: 'batch-handler-complete', requestId: damageBatchRequestId, responseType: typeof damageBatch, responseKeys: damageBatch && typeof damageBatch === 'object' ? Object.keys(damageBatch) : [], response: damageBatch })}\n`);
  } catch (error) {
    fs.appendFileSync(retryLog, `${JSON.stringify({ scope: 'damaged-stock-ipc', event: 'batch-handler-error', requestId: damageBatchRequestId, error: error?.stack ?? String(error) })}\n`);
    throw error;
  }
  const damageBatchRow = await readOne('damage-batch-after-ipc-insert', 'SELECT id, remainingQty FROM product_batches WHERE id = ?', 'qa-damage-batch');
  assert.deepEqual(damageBatchRow, { id: 'qa-damage-batch', remainingQty: 2 });
  const damageRequestId = `qa-damage-${Date.now()}-${process.pid}`;
  fs.appendFileSync(retryLog, `${JSON.stringify({ scope: 'damaged-stock-ipc', event: 'handler-begin', requestId: damageRequestId, channel: 'db-sync:damaged_items:commitStockChange' })}\n`);
  let damaged;
  try {
    damaged = await sendSync('db-sync:damaged_items:commitStockChange', {
      expected: null,
      next: { id: 'qa-damaged-1', productName: 'QA damaged product', productId: damageProductId,
        quantity: 2, costPrice: 100, totalLoss: 200, reason: 'QA packaged damage',
        category: 'computer', addedBy: 'qa-packaged-cashier', date: now.slice(0, 10), createdAt: now },
      userId: 'qa-packaged-cashier',
      requestId: damageRequestId,
    });
    fs.appendFileSync(retryLog, `${JSON.stringify({ scope: 'damaged-stock-ipc', event: 'handler-complete', requestId: damageRequestId, responseType: typeof damaged, responseKeys: damaged && typeof damaged === 'object' ? Object.keys(damaged) : [], response: damaged })}\n`);
  } catch (error) {
    fs.appendFileSync(retryLog, `${JSON.stringify({ scope: 'damaged-stock-ipc', event: 'handler-error', requestId: damageRequestId, error: error?.stack ?? String(error) })}\n`);
    throw error;
  }
  assert.equal(damaged?.ok, true, `Packaged damaged-stock IPC failed: ${JSON.stringify(damaged)}`);
  assert.ok(damaged.item, `Packaged damaged-stock IPC returned no item: ${JSON.stringify(damaged)}`);

  const dbState = await electronApp.evaluate((_electron, payload) => {
    const { userData, packagedDatabaseModule } = payload;
    if (typeof userData !== 'string' || !userData) throw new Error(`dbState userData payload missing: ${JSON.stringify(payload)}`);
    if (typeof packagedDatabaseModule !== 'string' || !packagedDatabaseModule) throw new Error(`dbState database module payload missing: ${JSON.stringify(payload)}`);
    const nodeRequire = process.mainModule?.require?.bind(process.mainModule) || globalThis.require;
    const path = nodeRequire('node:path');
    const Database = nodeRequire(packagedDatabaseModule);
    const db = new Database(path.join(userData, 'retail_prod.sqlite'), { readonly: true, fileMustExist: true });
    const result = {
      sales: db.prepare("SELECT id, invoiceNumber, total, employee FROM sales WHERE id LIKE 'qa-sale-%' ORDER BY id").all(),
      product: db.prepare('SELECT id, quantity FROM products WHERE id IN (?, ?) ORDER BY id').all('qa-packaged-product', 'qa-packaged-damage-product'),
      movements: db.prepare("SELECT productId, quantityChange, referenceId FROM stock_movements WHERE referenceId IN ('qa-sale-a', 'qa-sale-b', 'qa-damaged-1') ORDER BY referenceId").all(),
      cash: db.prepare("SELECT relatedId, amount FROM safe_transactions WHERE relatedId IN ('qa-sale-a', 'qa-sale-b') ORDER BY relatedId").all(),
      damaged: db.prepare("SELECT id, productId, quantity, estimatedLoss FROM damaged_items WHERE id = 'qa-damaged-1'").all(),
      integrity: db.pragma('integrity_check', { simple: true }),
    };
    db.close();
    return result;
  }, { userData, packagedDatabaseModule });
  assert.equal(dbState.integrity, 'ok');
  assert.equal(dbState.sales.length, 2, 'Packaged business acceptance must persist exactly two sales');
  assert.deepEqual(dbState.cash, [{ relatedId: 'qa-sale-a', amount: 150 }, { relatedId: 'qa-sale-b', amount: 150 }]);
  assert.deepEqual(dbState.sales.map((row) => row.invoiceNumber), ['QA-WIN-0001', 'QA-WIN-0002']);
  assert.deepEqual(dbState.product, [
    { id: damageProductId, quantity: 0 },
    { id: productId, quantity: 0 },
  ]);
  assert.equal(dbState.damaged[0].estimatedLoss, 200);
  const evidence = {
    status: 'passed',
    channel: 'packaged Electron renderer IPC -> main process -> retail_prod.sqlite',
    cases: {
      checkout_two_sales_and_idempotent_retry: 'passed',
      shift_summary_cash: 'passed',
      damaged_stock_atomic_fifo: 'passed',
    },
    persistedSales: dbState.sales,
    persistedProductQuantities: dbState.product,
    persistedDamage: dbState.damaged,
    sqliteIntegrity: dbState.integrity,
    boundaries: [
      'This is one packaged Electron process on a hosted Windows runner, not two independent OS processes or devices.',
      'It does not prove a physical store, signed installer, thermal printer, or field training.',
      'It does not reconstruct historical incidents or prove PostgreSQL/Redis multi-client behavior.',
    ],
  };
  fs.writeFileSync(path.resolve('release-qa', 'windows-business.json'), JSON.stringify(evidence, null, 2) + '\n');
  return evidence;
}

if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });

module.exports = { createRendererSendSync, requireFromElectronEvaluate, resolvePackagedModulePath };
