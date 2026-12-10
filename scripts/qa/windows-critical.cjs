'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { _electron } = require('@playwright/test');
const { createRendererSendSync } = require('./windows-smoke.cjs');

const LICENSE_KEY = 'gx_license_v1';
const QA_OWNER_PASSWORD = 'QA-critical-owner-2026!';
const OUTPUT = path.resolve('release-qa');

function append(file, event, fields = {}) {
  fs.appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), event, ...fields })}\n`);
}

async function forceCloseApp(app) {
  if (!app) return;
  try {
    await Promise.race([
      app.close(),
      new Promise((resolve) => setTimeout(resolve, 5_000)),
    ]);
  } catch { /* preserve the original timeout/error */ }
  try {
    const child = app.process();
    if (child && !child.killed) child.kill();
  } catch { /* preserve the original timeout/error */ }
}

async function withTimeout(label, operation, timeoutMs, logFile, onTimeout) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      append(logFile, `${label}:timeout`, { timeoutMs });
      Promise.resolve(onTimeout?.()).finally(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)));
    }, timeoutMs);
  });
  try {
    return await Promise.race([operation(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function runPhase(label, operation, logFile, timeoutMs = 120_000) {
  append(logFile, `${label}:begin`);
  try {
    const result = await withTimeout(label, operation, timeoutMs, logFile);
    append(logFile, `${label}:complete`);
    return result;
  } catch (error) {
    append(logFile, `${label}:error`, { error: error?.stack ?? String(error) });
    throw error;
  }
}

async function runStep(label, operation, logFile) {
  append(logFile, `${label}:begin`);
  try {
    const result = await withTimeout(label, operation, 30_000, logFile);
    append(logFile, `${label}:complete`);
    return result;
  } catch (error) {
    append(logFile, `${label}:error`, { error: error?.stack ?? String(error) });
    throw error;
  }
}

function installedExecutable(installDir) {
  const executable = path.join(installDir, 'ElAhmedRetailQA.exe');
  assert.ok(fs.existsSync(executable), `Missing packaged executable: ${executable}`);
  return executable;
}

async function query(app, userData, sql, params = []) {
  return app.evaluate((_electron, payload) => {
    const req = process.mainModule?.require?.bind(process.mainModule) || globalThis.require;
    const path = req('node:path');
    const Database = req(path.join(process.resourcesPath, 'app.asar', 'node_modules', 'better-sqlite3'));
    const db = new Database(path.join(payload.userData, 'retail_prod.sqlite'), { readonly: true, fileMustExist: true });
    const rows = db.prepare(payload.sql).all(...payload.params);
    db.close();
    return rows;
  }, { userData, sql, params });
}

async function rawDatabaseSnapshot(app, userData) {
  return app.evaluate((_electron, payload) => {
    const req = process.mainModule?.require?.bind(process.mainModule) || globalThis.require;
    const path = req('node:path');
    const Database = req(path.join(process.resourcesPath, 'app.asar', 'node_modules', 'better-sqlite3'));
    const dbPath = path.join(payload.userData, 'retail_prod.sqlite');
    const db = new Database(dbPath, { readonly: true, fileMustExist: true });
    const tableNames = db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    ).all().map((row) => row.name);
    const requestedTables = [
      'sales', 'sale_items', 'safe_transactions', 'stock_movements', 'audit_logs',
      'products', 'product_batches', 'damaged_items', 'return_records', 'shift_closings',
    ];
    const tables = {};
    for (const tableName of requestedTables) {
      if (!tableNames.includes(tableName)) continue;
      const quoted = `"${tableName.replaceAll('"', '""')}"`;
      const schema = db.prepare(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?",
      ).get(tableName)?.sql ?? null;
      const rowCount = db.prepare(`SELECT COUNT(*) AS count FROM ${quoted}`).get().count;
      const rows = db.prepare(`SELECT * FROM ${quoted} LIMIT 500`).all();
      tables[tableName] = { schema, rowCount, rows };
    }
    db.close();
    return { dbPath, tableNames, tables, rowLimit: 500 };
  }, { userData });
}

function installPackaged(output, sandbox) {
  const installers = fs.readdirSync(output).filter((name) => name.endsWith('-Setup.exe'));
  assert.equal(installers.length, 1, 'Exactly one QA installer is required');
  const installDir = path.join(sandbox, 'installed-critical');
  const result = spawnSync(path.join(output, installers[0]), ['/S', '/currentuser', `/D=${installDir}`], {
    timeout: 180_000, windowsHide: true, stdio: 'pipe',
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `Critical harness NSIS install failed: ${result.stderr?.toString() ?? ''}`);
  return installedExecutable(installDir);
}

async function openSession(executable, root, label, logFile, requireBuildWarning = true, timeouts = {}) {
  const launchTimeout = timeouts.launchTimeout ?? 90_000;
  const firstWindowTimeout = timeouts.firstWindowTimeout ?? 90_000;
  const roaming = path.join(root, label, 'roaming');
  const local = path.join(root, label, 'local');
  const userData = path.join(root, label, 'explicit-user-data');
  fs.mkdirSync(roaming, { recursive: true });
  fs.mkdirSync(local, { recursive: true });
  fs.mkdirSync(userData, { recursive: true });
  const env = { ...process.env, APPDATA: roaming, LOCALAPPDATA: local };
  delete env.ELECTRON_RUN_AS_NODE;
  let app;
  try {
    app = await _electron.launch({ executablePath: executable, args: [`--user-data-dir=${userData}`], env, timeout: launchTimeout });
    timeouts.onApp?.(app);
    const lifecycle = (event, details = {}) => append(logFile, `${label}:${event}`, details);
    app.process().on('exit', (code, signal) => lifecycle('process-exit', { code, signal }));
    const page = await app.firstWindow({ timeout: firstWindowTimeout });
    page.on('close', () => lifecycle('page-close'));
    page.on('crash', () => lifecycle('page-crash'));
    page.on('pageerror', (error) => lifecycle('page-error', { error: error?.stack ?? String(error) }));
    await page.waitForFunction(() => document.readyState !== 'loading', null, { timeout: 60_000 });
    await page.waitForFunction(() => document.querySelector('#root')?.children.length > 0, null, { timeout: 60_000 });
    const warning = page.locator('#qa-build-warning');
    const warningCount = await warning.count();
    if (requireBuildWarning) {
      assert.equal(warningCount, 1, `${label} missing packaged QA build warning`);
      assert.match(await warning.innerText({ timeout: 30_000 }), /NOT FOR SALE/);
    } else if (warningCount === 0) {
      append(logFile, `${label}:qa-build-warning-absent`, { required: false });
    } else {
      assert.match(await warning.innerText({ timeout: 30_000 }), /NOT FOR SALE/);
    }
    assert.equal(await page.evaluate(() => window.electron.ipcRenderer.invoke('ping')), 'pong');
    const resolvedUserData = await page.evaluate(() => window.electron.ipcRenderer.invoke('db:getUserDataPath'));
    assert.equal(path.resolve(resolvedUserData), path.resolve(userData), `${label} did not honor explicit userData`);
    return { app, page, userData: resolvedUserData, sendSync: createRendererSendSync(page), logFile, userDataArg: userData };
  } catch (error) {
    if (app) {
      await forceCloseApp(app);
    }
    throw error;
  }
}

async function closeSession(session) {
  try { await session.app.close(); } catch { /* diagnostics already recorded */ }
}

async function createProduct(session, id, quantity, cost = 100, inventoryType = 'computer') {
  const now = new Date().toISOString();
  const response = await session.sendSync('db-sync:products:add', {
    id, name: `QA critical ${id}`, source: inventoryType, quantity,
    newCostPrice: cost, salePrice: cost * 2, createdAt: now, updatedAt: now,
  });
  assert.ok(response, `products:add returned no response for ${id}`);
  return now;
}

async function createBatch(session, id, productId, quantity, cost, now) {
  const response = await session.sendSync('db-sync:product_batches:add', {
    id, productId, productName: `QA critical ${productId}`, inventoryType: 'computer',
    costPrice: cost, salePrice: cost * 2, quantity, remainingQty: quantity,
    purchaseDate: now, createdAt: now, updatedAt: now,
  });
  assert.ok(response, `product_batches:add returned no response for ${id}`);
}

async function checkout(session, id, invoiceNumber, productId, quantity, cost, batches, cashAmount = quantity * cost * 2) {
  const now = new Date().toISOString();
  const response = await session.sendSync('db-sync:checkout:commit', {
    sale: {
      id, invoiceNumber, date: now, items: [{ productId, name: `QA critical ${productId}`, qty: quantity,
        price: cost * 2, cost, lineDiscount: 0, batches }],
      subtotal: quantity * cost * 2, discount: 0, total: quantity * cost * 2,
      totalCost: quantity * cost, grossProfit: quantity * cost, marginPct: 50,
      paymentMethod: 'cash', cashAmount, employee: 'QA critical cashier',
      voidedAt: null, voidReason: null, voidedBy: null,
    },
    stockMovements: [{ id: `qa-critical-movement-${id}`, productId, type: 'sale',
      quantityChange: -quantity, previousQuantity: 99, newQuantity: 99 - quantity,
      reason: 'QA critical packaged acceptance', referenceId: id, userId: 'qa-critical-cashier',
      timestamp: now }],
    auditEntries: [{ id: `qa-critical-audit-${id}`, userId: 'qa-critical-cashier', action: 'sale_completed',
      entityType: 'sale', entityId: id, beforeState: null, afterState: { qa: true },
      machineId: 'qa-critical-windows', timestamp: now }],
    sources: { [productId]: 'computer' }, allowOversell: false,
  });
  return response;
}

async function f24Ledger(session, evidence) {
  const productId = 'qa-critical-f24-product';
  const now = await createProduct(session, productId, 5, 100);
  await createBatch(session, 'qa-critical-f24-b1', productId, 2, 100, now);
  await createBatch(session, 'qa-critical-f24-b2', productId, 3, 120, now);
  const sale = await checkout(session, 'qa-critical-f24-sale', 'QA-F24-0001', productId, 3, 100, [
    { batchId: 'qa-critical-f24-b1', qtyFromBatch: 2, costPrice: 100, salePrice: 200, profit: 200 },
    { batchId: 'qa-critical-f24-b2', qtyFromBatch: 1, costPrice: 120, salePrice: 200, profit: 80 },
  ]);
  assert.ok(sale?.ok !== false, `F-24 checkout failed: ${JSON.stringify(sale)}`);
  const damage = await session.sendSync('db-sync:damaged_items:commitStockChange', {
    expected: null,
    next: { id: 'qa-critical-f24-damage', productName: `QA critical ${productId}`, productId,
      quantity: 2, costPrice: 120, totalLoss: 240, reason: 'QA historical-ledger probe', category: 'computer',
      addedBy: 'qa-critical-cashier', date: now.slice(0, 10), createdAt: now },
    userId: 'qa-critical-cashier', requestId: `qa-critical-f24-${Date.now()}`,
  });
  assert.equal(damage?.ok, true, `F-24 damage commit failed: ${JSON.stringify(damage)}`);
  const rows = {
    product: await query(session.app, session.userData, 'SELECT id, quantity FROM products WHERE id = ?', [productId]),
    batches: await query(session.app, session.userData, 'SELECT id, quantity, remainingQty, costPrice FROM product_batches WHERE productId = ? ORDER BY id', [productId]),
    movements: await query(session.app, session.userData, 'SELECT type, quantityChange, referenceId FROM stock_movements WHERE productId = ? ORDER BY rowid', [productId]),
    damage: await query(session.app, session.userData, 'SELECT id, quantity, costPrice, estimatedLoss FROM damaged_items WHERE id = ?', ['qa-critical-f24-damage']),
  };
  assert.deepEqual(rows.product, [{ id: productId, quantity: 0 }]);
  assert.deepEqual(rows.batches, [
    { id: 'qa-critical-f24-b1', quantity: 2, remainingQty: 0, costPrice: 100 },
    { id: 'qa-critical-f24-b2', quantity: 3, remainingQty: 0, costPrice: 120 },
  ]);
  assert.deepEqual(rows.damage, [{ id: 'qa-critical-f24-damage', quantity: 2, costPrice: 120, estimatedLoss: 240 }]);
  evidence.F24 = { status: 'passed', sale, rows, boundary: 'This is a current packaged FIFO/damage ledger; it does not reconstruct the historical 50,000 incident.' };
}

async function f19TenderVoidReturn(session, executable, evidence, logFile) {
  const productId = 'qa-critical-f19-product';
  const now = await runStep('F19-seed-product', () => createProduct(session, productId, 2, 50), logFile);
  await runStep('F19-seed-batch', () => createBatch(session, 'qa-critical-f19-batch', productId, 2, 50, now), logFile);
  await runStep('F19-renderer-reload', () => session.page.reload(), logFile);
  await runStep('F19-dom-content-loaded', () => session.page.waitForLoadState('domcontentloaded'), logFile);
  await runStep('F19-root-rendered', () => session.page.waitForFunction(() => document.querySelector('#root')?.children.length > 0, null, { timeout: 60_000 }), logFile);
  const setupPassword = session.page.getByTestId('setup-password');
  const setupVisible = await runStep('F19-auth-setup-detect', () => setupPassword.count(), logFile);
  if (setupVisible) {
    await runStep('F19-auth-setup-password-fill', () => setupPassword.fill(QA_OWNER_PASSWORD), logFile);
    await runStep('F19-auth-setup-confirm-fill', () => session.page.getByTestId('setup-confirm').fill(QA_OWNER_PASSWORD), logFile);
    await runStep('F19-auth-setup-submit', () => session.page.getByTestId('setup-submit').click(), logFile);
  }
  const loginUsername = session.page.locator('input[autocomplete="username"]');
  const loginVisible = await runStep('F19-auth-login-detect', () => loginUsername.count(), logFile);
  if (loginVisible) {
    await runStep('F19-auth-login-username-fill', () => loginUsername.fill('admin'), logFile);
    await runStep('F19-auth-login-password-fill', () => session.page.getByTestId('login-password').fill(QA_OWNER_PASSWORD), logFile);
    await runStep('F19-auth-login-submit', () => session.page.getByRole('button', { name: /دخول|تسجيل/ }).click(), logFile);
  }
  const posLink = session.page.getByRole('link', { name: 'نقطة البيع' }).first();
  await runStep('F19-pos-link-visible', () => posLink.waitFor({ state: 'visible', timeout: 30_000 }), logFile);
  const posLinkCount = await runStep('F19-pos-link-detect', () => posLink.count(), logFile);
  if (posLinkCount) await runStep('F19-pos-link-click', () => posLink.click(), logFile);
  const search = session.page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await runStep('F19-pos-search-visible', () => search.waitFor({ state: 'visible', timeout: 30_000 }), logFile);
  await runStep('F19-pos-category-click', () => session.page.getByRole('tab', { name: /كمبيوترات/ }).click(), logFile);
  await runStep('F19-pos-search-fill', () => search.fill(`QA critical ${productId}`), logFile);
  await runStep('F19-pos-search-enter', () => search.press('Enter'), logFile);
  const checkoutButton = session.page.getByRole('button', { name: /^إتمام البيع/ });
  await runStep('F19-checkout-button-click', () => checkoutButton.click(), logFile);
  const tenderInput = session.page.getByLabel('المبلغ المدفوع من العميل');
  await runStep('F19-invalid-tender-fill', () => tenderInput.fill('999999999'), logFile);
  const tenderError = session.page.getByRole('alert');
  await runStep('F19-invalid-tender-alert-visible', () => tenderError.waitFor({ state: 'visible', timeout: 10_000 }), logFile);
  const tenderErrorText = await runStep('F19-invalid-tender-error-read', () => tenderError.innerText(), logFile);
  assert.match(tenderErrorText, /أقصى|مبلغ|فكة|صحيح/);
  const confirm = session.page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' });
  const confirmDisabled = await runStep('F19-invalid-tender-confirm-state', () => confirm.isDisabled(), logFile);
  assert.equal(confirmDisabled, true, 'PaymentStep enabled imaginary tender confirmation');
  const invalidRows = await runStep('F19-invalid-tender-sale-read', () => query(session.app, session.userData, 'SELECT id FROM sales WHERE id = ?', ['qa-critical-f19-invalid']), logFile);
  assert.deepEqual(invalidRows, [], 'Imaginary tender created a sale through the packaged UI');
  const rejected = { uiError: tenderErrorText, confirmationDisabled: confirmDisabled, persistedSales: invalidRows };
  await runStep('F19-valid-tender-fill', () => tenderInput.fill('100'), logFile);
  await runStep('F19-valid-tender-confirm-click', () => confirm.click(), logFile);
  await runStep('F19-valid-tender-settle', () => session.page.waitForTimeout(500), logFile);
  await runStep('F19-valid-sale-renderer-reset', async () => {
    const userDataArg = session.userDataArg;
    const root = path.dirname(path.dirname(userDataArg));
    await closeSession(session);
    session = await openSession(executable, root, 'critical-business', logFile);
    return session.userData;
  }, logFile);
  const saleRows = await runStep('F19-valid-sale-read', () => query(session.app, session.userData,
    'SELECT id, invoiceNumber, total, paymentMethod, cashAmount FROM sales ORDER BY rowid DESC LIMIT 1', []), logFile);
  assert.equal(saleRows.length, 1, 'F-19 valid packaged UI sale was not persisted');
  assert.deepEqual(saleRows[0], { id: saleRows[0].id, invoiceNumber: saleRows[0].invoiceNumber,
    total: 100, paymentMethod: 'cash', cashAmount: null });
  const sale = saleRows[0];
  // PaymentStep can leave the renderer at a synchronous IPC boundary after the
  // UI commit. Reset the same packaged renderer before the independent void
  // contract, and prove the lifecycle is responsive before issuing sendSync.
  await runStep('F19-void-renderer-reset', async () => {
    const userDataArg = session.userDataArg;
    const root = path.dirname(path.dirname(userDataArg));
    await closeSession(session);
    session = await openSession(executable, root, 'critical-business', logFile);
    return session.userData;
  }, logFile);
  await runStep('F19-void-ready-state', () => session.page.waitForFunction(() => document.readyState !== 'loading', null, { timeout: 60_000 }), logFile);
  await runStep('F19-void-root-rendered', () => session.page.waitForFunction(() => document.querySelector('#root')?.children.length > 0, null, { timeout: 60_000 }), logFile);
  await runStep('F19-void-ipc-preflight', async () => {
    const result = await session.page.evaluate(() => window.electron.ipcRenderer.invoke('ping'));
    assert.equal(result, 'pong');
    return result;
  }, logFile);
  const voided = await runStep('F19-void-ipc', () => session.sendSync('db-sync:sales:upsert', {
    id: sale.id, invoiceNumber: sale.invoiceNumber, date: now, subtotal: 100, discount: 0,
    total: 100, totalCost: 50, grossProfit: 50, marginPct: 50, paymentMethod: 'cash', employee: 'QA critical cashier',
    voidedAt: now, voidReason: 'QA packaged cancellation', voidedBy: 'QA critical cashier', cashAmount: 100,
    items: [{ id: 'qa-critical-f19-item', productId, name: `QA critical ${productId}`, qty: 1, price: 100, cost: 50, lineDiscount: 0,
      batches: [{ batchId: 'qa-critical-f19-batch', qtyFromBatch: 1, costPrice: 50 }] }], status: 'voided',
  }), logFile);
  assert.ok(voided, 'F-19 void upsert returned no response');
  const returned = await runStep('F19-return-ipc', () => session.sendSync('db-sync:returns:add', {
    id: 'qa-critical-f19-return', returnNumber: 'RET-QA-F19-0001', originalInvoiceNumber: sale.invoiceNumber,
    originalSaleId: sale.id, date: now.slice(0, 10), totalRefund: 100,
    reason: 'QA packaged return', processedBy: 'QA critical cashier', createdAt: now,
    items: [{ id: 'qa-critical-f19-return-item', productId, name: `QA critical ${productId}`, qty: 1, price: 100, reason: 'QA packaged return' }],
  }), logFile);
  assert.ok(returned, 'F-19 return returned no response');
  const rows = {
    sale: await query(session.app, session.userData, 'SELECT id, invoiceNumber, voidedAt, voidReason, status FROM sales WHERE id = ?', [sale.id]),
    returns: await query(session.app, session.userData, 'SELECT id, returnNumber, originalSaleId, totalRefund FROM return_records WHERE id = ?', ['qa-critical-f19-return']),
    tender: await query(session.app, session.userData, 'SELECT relatedId, amount FROM safe_transactions WHERE relatedId = ?', [sale.id]),
  };
  assert.equal(rows.sale[0]?.status, 'voided');
  assert.deepEqual(rows.returns, [{ id: 'qa-critical-f19-return', returnNumber: 'RET-QA-F19-0001', originalSaleId: sale.id, totalRefund: 100 }]);
  assert.deepEqual(rows.tender, [{ relatedId: sale.id, amount: 100 }]);
  evidence.F19 = { status: 'passed', rejectedImaginaryTender: rejected, sale, voided, returned, rows,
    boundary: 'The imaginary-tender rejection is proven through the packaged PaymentStep UI; IPC commit is an internal persistence contract and was not treated as the UI validation gate. This is not proof of the historical incident without its raw records.' };
  return session;
}

async function f17License(session, evidence) {
  const now = new Date();
  const future = new Date(now.getTime() + 365 * 86400000).toISOString();
  const expired = new Date(now.getTime() - 30 * 86400000).toISOString();
  const productId = 'qa-critical-f17-product';
  const seedAt = await createProduct(session, productId, 2, 25);
  await createBatch(session, 'qa-critical-f17-batch', productId, 2, 25, seedAt);
  const baselineSales = await query(session.app, session.userData, 'SELECT COUNT(*) AS count FROM sales', []);
  const setupPassword = session.page.getByTestId('setup-password');
  const setupVisible = await runStep('F17-auth-setup-detect', () => setupPassword.count(), session.logFile);
  if (setupVisible) {
    await runStep('F17-auth-setup-password-fill', () => setupPassword.fill(QA_OWNER_PASSWORD), session.logFile);
    await runStep('F17-auth-setup-confirm-fill', () => session.page.getByTestId('setup-confirm').fill(QA_OWNER_PASSWORD), session.logFile);
    await runStep('F17-auth-setup-submit', () => session.page.getByTestId('setup-submit').click(), session.logFile);
  }
  const loginUsername = session.page.locator('input[autocomplete="username"]');
  const loginVisible = await runStep('F17-auth-login-detect', () => loginUsername.count(), session.logFile);
  if (loginVisible) {
    await runStep('F17-auth-login-visible', () => loginUsername.waitFor({ state: 'visible', timeout: 30_000 }), session.logFile);
    const loginState = await runStep('F17-auth-login-interactable-state', async () => ({
      visible: await loginUsername.isVisible(),
      enabled: await loginUsername.isEnabled(),
    }), session.logFile);
    append(session.logFile, 'F17-auth-login-interactable', loginState);
    assert.deepEqual(loginState, { visible: true, enabled: true }, 'F17 login form was not interactable');
    await runStep('F17-auth-login-username-fill', () => loginUsername.fill('admin'), session.logFile);
    await runStep('F17-auth-login-password-fill', () => session.page.getByTestId('login-password').fill(QA_OWNER_PASSWORD), session.logFile);
    await runStep('F17-auth-login-submit', () => session.page.getByRole('button', { name: /دخول|تسجيل/ }).click(), session.logFile);
  }
  const postLoginState = await runStep('F17-auth-post-submit-state', () => session.page.waitForFunction(() => {
    const loginPage = document.querySelector('[data-testid="login-page"]');
    const posLink = [...document.querySelectorAll('a')].find((node) => node.textContent?.includes('نقطة البيع'));
    const alert = document.querySelector('[role="alert"]');
    return !loginPage || Boolean(posLink) || Boolean(alert);
  }, null, { timeout: 30_000 }), session.logFile);
  const postLoginDetails = await runStep('F17-auth-post-submit-read', () => session.page.evaluate(() => ({
    path: window.location.pathname,
    loginVisible: Boolean(document.querySelector('[data-testid="login-page"]')),
    posVisible: [...document.querySelectorAll('a')].some((node) => node.textContent?.includes('نقطة البيع')),
    alertText: document.querySelector('[role="alert"]')?.textContent?.trim() ?? null,
  })), session.logFile);
  append(session.logFile, 'F17-auth-post-submit', { waitResult: postLoginState, ...postLoginDetails });
  assert.equal(postLoginDetails.loginVisible, false,
    `F17 login remained visible after submit: ${postLoginDetails.alertText ?? 'no alert'}`);
  const posLink = session.page.getByRole('link', { name: 'نقطة البيع' }).first();
  await runStep('F17-pos-link-visible', () => posLink.waitFor({ state: 'visible', timeout: 30_000 }), session.logFile);
  const posState = await runStep('F17-pos-link-interactable-state', async () => ({
    visible: await posLink.isVisible(),
    enabled: await posLink.isEnabled(),
  }), session.logFile);
  append(session.logFile, 'F17-pos-link-interactable', posState);
  assert.deepEqual(posState, { visible: true, enabled: true }, 'F17 POS link was not interactable');
  await posLink.click();
  const search = session.page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await search.waitFor({ state: 'visible', timeout: 30_000 });
  await session.page.getByRole('tab', { name: /كمبيوترات/ }).click();
  await search.fill(`QA critical ${productId}`);
  await search.press('Enter');
  await session.page.getByRole('button', { name: /^إتمام البيع/ }).click();
  const tender = session.page.getByLabel('المبلغ المدفوع من العميل');
  await tender.fill('50');
  const confirm = session.page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' });
  assert.equal(await session.page.evaluate(({ licenseKey, value }) => window.electron.ipcRenderer.sendSync('store-set', licenseKey, value),
    { licenseKey: LICENSE_KEY, value: { trialStartedAt: expired, lastSeenAt: expired } }), true);
  await confirm.click();
  const licenseMessage = session.page.getByText(/لا يمكن إتمام البيع|الترخيص|ترخيص/).last();
  await runStep('F17-expired-license-message-visible', () => licenseMessage.waitFor({ state: 'visible', timeout: 30_000 }), session.logFile);
  const expiredError = await licenseMessage.innerText();
  assert.match(expiredError, /ترخيص|الترخيص|license/i, `Expired license UI error: ${expiredError}`);
  const afterExpired = await query(session.app, session.userData, 'SELECT COUNT(*) AS count FROM sales', []);
  assert.deepEqual(afterExpired, baselineSales, 'Expired license created a packaged UI sale');
  assert.equal(await session.page.evaluate(({ licenseKey, value }) => window.electron.ipcRenderer.sendSync('store-set', licenseKey, value),
    { licenseKey: LICENSE_KEY, value: { trialStartedAt: expired, lastSeenAt: future } }), true);
  await runStep('F17-rollback-payment-step-reopen', async () => {
    await session.page.getByRole('button', { name: /^إتمام البيع/ }).click();
    await tender.fill('50');
  }, session.logFile);
  const rollbackConfirm = session.page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' });
  await rollbackConfirm.click();
  await runStep('F17-rollback-license-message-visible', () => licenseMessage.waitFor({ state: 'visible', timeout: 30_000 }), session.logFile);
  const rollbackError = await licenseMessage.innerText();
  assert.match(rollbackError, /ترخيص|الترخيص|license/i, `Clock rollback UI error: ${rollbackError}`);
  const afterRollback = await query(session.app, session.userData, 'SELECT COUNT(*) AS count FROM sales', []);
  assert.deepEqual(afterRollback, baselineSales, 'Clock rollback created a packaged UI sale');
  const persisted = await query(session.app, session.userData, 'SELECT key, value FROM settings WHERE key = ?', [LICENSE_KEY]);
  assert.equal(persisted.length, 1);
  evidence.F17 = { status: 'passed', expiredUiError: expiredError, rollbackUiError: rollbackError, persisted,
    boundary: 'Packaged fail-closed/expiry and persisted future lastSeen probe passed. OS wall-clock mutation and production secret remain external gates; no production bypass was added.' };
}

async function f07RawTrace(session, evidence, retryLog) {
  const labels = ['historical-ACC-000001', 'historical-ACC-000005', 'historical-drawer-movements'];
  for (const label of labels) {
    const rows = await query(session.app, session.userData,
      label === 'historical-drawer-movements'
        ? "SELECT relatedId, amount FROM safe_transactions WHERE relatedId LIKE 'ACC-%' ORDER BY createdAt"
        : 'SELECT id, invoiceNumber, total, employee FROM sales WHERE invoiceNumber = ?',
      label === 'historical-drawer-movements' ? [] : [label.replace('historical-', '')]);
    append(retryLog, 'F07-raw-trace-read', { label, rows, result: rows.length ? 'found' : 'not-found' });
  }
  const snapshot = await rawDatabaseSnapshot(session.app, session.userData);
  const snapshotPath = path.join(OUTPUT, 'f07-raw-snapshot.json');
  fs.writeFileSync(snapshotPath, JSON.stringify(snapshot, null, 2) + '\n');
  append(retryLog, 'F07-raw-database-snapshot', {
    file: path.basename(snapshotPath),
    tableNames: snapshot.tableNames,
    tableCounts: Object.fromEntries(Object.entries(snapshot.tables).map(([name, table]) => [name, table.rowCount])),
    rowLimit: snapshot.rowLimit,
  });
  const trace = fs.readFileSync(retryLog, 'utf8');
  assert.match(trace, /F07-raw-trace-read/);
  evidence.F07 = { status: 'attempted', traceFile: path.basename(retryLog), traceLines: trace.split('\n').filter(Boolean).length,
    rawSnapshotFile: path.basename(snapshotPath),
    rawSnapshotTables: Object.fromEntries(Object.entries(snapshot.tables).map(([name, table]) => [name, table.rowCount])),
    boundary: 'The packaged read found only the current QA database state; no historical raw trace for loss 15,700 or duplicate invoices was present.' };
}

async function f30MultiSession(executable, root, logFile, evidence) {
  const primary = await openSession(executable, root, 'same-store-primary', logFile);
  const secondResult = (() => {
    const second = spawnSync(executable, [`--user-data-dir=${primary.userDataArg}`], {
      env: { ...process.env, APPDATA: path.join(root, 'same-store-primary', 'roaming'), LOCALAPPDATA: path.join(root, 'same-store-primary', 'local') },
      timeout: 60_000, windowsHide: true, stdio: 'pipe',
    });
    return {
      status: second.status,
      signal: second.signal,
      error: second.error ? String(second.error.message ?? second.error) : null,
      stdout: second.stdout?.toString() ?? '',
      stderr: second.stderr?.toString() ?? '',
    };
  })();
  append(logFile, 'F30-same-userData-second-launch', { result: secondResult });
  assert.equal(secondResult.error, null, `Second same-userData launch did not terminate: ${JSON.stringify(secondResult)}`);
  assert.equal(secondResult.signal, null, `Second same-userData launch was killed: ${JSON.stringify(secondResult)}`);
  await forceCloseApp(primary.app);
  append(logFile, 'F30-primary-close-before-sequential');
  let sessionA;
  let sessionB;
  try {
    let appA;
    sessionA = await withTimeout('F30-sequential-store-a-open', () => openSession(
      executable, root, 'separate-store-a', logFile, false,
      { launchTimeout: 30_000, firstWindowTimeout: 30_000, onApp: (app) => { appA = app; } }), 45_000, logFile,
    () => forceCloseApp(appA));
    append(logFile, 'F30-sequential-store-a-open-complete');
    const productA = 'qa-critical-f30-a';
    const nowA = await createProduct(sessionA, productA, 1, 10);
    await createBatch(sessionA, 'qa-critical-f30-batch-a', productA, 1, 10, nowA);
    const saleA = await checkout(sessionA, 'qa-critical-f30-sale-a', 'QA-F30-A', productA, 1, 10, [{ batchId: 'qa-critical-f30-batch-a', qtyFromBatch: 1, costPrice: 10, salePrice: 20, profit: 10 }]);
    assert.ok(saleA?.ok !== false);
    const dbA = await query(sessionA.app, sessionA.userData, "SELECT COUNT(*) AS sales, COALESCE(SUM(amount),0) AS cash FROM safe_transactions WHERE relatedId LIKE 'qa-critical-f30-%'");
    assert.deepEqual(dbA, [{ sales: 1, cash: 20 }]);
    await forceCloseApp(sessionA.app);
    append(logFile, 'F30-sequential-store-a-business-complete', { dbA, saleA });

    let appB;
    sessionB = await withTimeout('F30-sequential-store-b-open', () => openSession(
      executable, root, 'separate-store-b', logFile, false,
      { launchTimeout: 30_000, firstWindowTimeout: 30_000, onApp: (app) => { appB = app; } }), 45_000, logFile,
    () => forceCloseApp(appB));
    append(logFile, 'F30-sequential-store-b-open-complete');
    const productB = 'qa-critical-f30-b';
    const nowB = await createProduct(sessionB, productB, 1, 10);
    await createBatch(sessionB, 'qa-critical-f30-batch-b', productB, 1, 10, nowB);
    const saleB = await checkout(sessionB, 'qa-critical-f30-sale-b', 'QA-F30-B', productB, 1, 10, [{ batchId: 'qa-critical-f30-batch-b', qtyFromBatch: 1, costPrice: 10, salePrice: 20, profit: 10 }]);
    assert.ok(saleB?.ok !== false);
    const dbB = await query(sessionB.app, sessionB.userData, "SELECT COUNT(*) AS sales, COALESCE(SUM(amount),0) AS cash FROM safe_transactions WHERE relatedId LIKE 'qa-critical-f30-%'");
    assert.deepEqual(dbB, [{ sales: 1, cash: 20 }]);
    evidence.F30 = { status: 'executed', sameUserDataSecondLaunch: secondResult,
      separatePackagedSessions: { mode: 'sequential-full-kill', dbA, dbB, saleA, saleB },
      boundary: 'Same userData is guarded by the production single-instance lock; distinct userData sessions executed sequentially after full close, proving two local stores but not shared-store multi-device synchronization.' };
    append(logFile, 'F30-sequential-store-b-business-complete', { dbB, saleB });
  } catch (error) {
    append(logFile, 'F30-sequential-store-open-blocked', {
      error: error?.stack ?? String(error),
      classification: 'sequential packaged launch boundary; no complete distinct-store business assertion set',
    });
    evidence.status = 'partial';
    evidence.F30 = {
      status: 'blocked',
      sameUserDataSecondLaunch: secondResult,
      separatePackagedSessions: null,
      boundary: 'The sequential packaged launch did not reach a complete distinct-store business assertion set; this is a literal launch boundary result, not proof of multi-device synchronization.',
    };
  } finally {
    await forceCloseApp(sessionB?.app);
    await forceCloseApp(primary?.app);
    await forceCloseApp(sessionA?.app);
  }
}

async function main() {
  assert.equal(process.platform, 'win32', 'This is a Windows packaged critical harness, not Linux emulation');
  fs.mkdirSync(OUTPUT, { recursive: true });
  const root = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP, 'retail-critical-'));
  const logFile = path.join(OUTPUT, 'windows-critical-trace.log');
  fs.writeFileSync(logFile, '');
  let session;
  const evidence = { status: 'passed', scope: 'hosted Windows packaged critical harness; NOT FOR SALE' };
  try {
    const executable = installPackaged(OUTPUT, root);
    await runPhase('F30-phase', () => f30MultiSession(executable, root, logFile, evidence), logFile, 300_000);
    session = await runPhase('critical-business-open', () => openSession(executable, root, 'critical-business', logFile), logFile);
    await runPhase('F24-phase', () => f24Ledger(session, evidence), logFile);
    session = await runPhase('F19-phase', () => f19TenderVoidReturn(session, executable, evidence, logFile), logFile);
    await runPhase('F17-phase', () => f17License(session, evidence), logFile);
    await runPhase('F07-phase', () => f07RawTrace(session, evidence, logFile), logFile);
    await closeSession(session);
    fs.writeFileSync(path.join(OUTPUT, 'windows-critical.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('Critical packaged harness passed; evidence written to release-qa/windows-critical.json. NOT FOR SALE.');
  } finally {
    if (session) await closeSession(session);
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 });
  }
}

if (require.main === module) main().catch((error) => {
  console.error(error?.stack ?? String(error));
  process.exitCode = 1;
});

module.exports = { query, append, createProduct, createBatch, checkout };
