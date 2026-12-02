#!/usr/bin/env node
// F-24 compiled WEB business acceptance. No seeded users, business-state injection,
// SQL, repository imports, product-source changes, or storage writes by this harness.
const { chromium, expect: baseExpect } = require('/home/ubuntu/retail-dec/f24-pr/node_modules/@playwright/test');
const expect = baseExpect.configure({ timeout: 45000 });
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const [label = 'before', portArg = '5044'] = process.argv.slice(2);
const port = Number(portArg);
const root = `/home/ubuntu/retail-dec/f24-web-runtime/${label}`;
const www = path.join(root, 'www');
const out = path.join(root, 'evidence');
fs.mkdirSync(out, { recursive: true });
const sha = fs.readFileSync(path.join(root, 'source-sha.txt'), 'utf8').trim();
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, `http://127.0.0.1:${port}`).pathname);
  let file = path.join(www, name);
  if (!file.startsWith(www + '/')) { res.writeHead(403).end(); return; }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(www, 'index.html');
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
const keys = ['gx_products', 'gx_mobiles_v2', 'gx_mobile_accessories_v1', 'gx_product_batches_v1', 'gx_damaged_items_v1', 'gx_sales_v2', 'gx_purchase_invoices', 'gx_stock_movements_v2', 'gx_devices_v2', 'gx_computers_v2', 'gx_cars', 'gx_car_oils', 'gx_car_spare_parts', 'gx_used_devices_v1', 'gx_warehouse_items', 'gx_computer_accessories_v1', 'gx_device_accessories_v1', 'gx_mobile_spare_parts_v1', 'gx_computer_spare_parts_v1', 'gx_device_spare_parts_v1', 'gx_returns_v2', 'gx_expenses_v1', 'gx_other_revenue_v1', 'gx_maintenance_orders_v1', 'gx_installments_v1', 'gx_repairs', 'gx_customers', 'gx_suppliers', 'gx_supplier_transactions', 'gx_wallet_transactions'];
const results = { label, sourceSha: sha, startedAt: new Date().toISOString(), method: 'All setup and business writes through ordinary public UI; page.evaluate is read-only.', scenarios: [], scriptAssets: {}, blockedRequests: [] };
let browser, currentPage, currentScenario;
const save = () => fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 2) + '\n');
const dump = async (page) => page.evaluate((names) => Object.fromEntries(names.map(k => [k, JSON.parse(localStorage.getItem(k) || '[]')])), keys);
const field = (scope, text, tag = 'input') => scope.locator('label').and(scope.getByText(text, { exact: true })).locator('..').locator(tag);
const kpi = (page, text) => page.getByText(text, { exact: true }).locator('xpath=..').locator('p.tabular-nums');
const numeric = (s) => Number(s.replace(/ج\.م/g, '').replace(/[٠-٩]/g, x => String('٠١٢٣٤٥٦٧٨٩'.indexOf(x))).replace(/٬/g, '').replace(/٫/g, '.').replace(/[^0-9.\-]/g, ''));
async function evidence(page, name, extra = {}) {
  const record = { name, capturedAt: new Date().toISOString(), url: page.url(), ...extra, state: await dump(page) };
  const stem = `${currentScenario.id}-${name}`;
  await page.screenshot({ path: path.join(out, stem + '.png'), fullPage: true });
  fs.writeFileSync(path.join(out, stem + '.json'), JSON.stringify(record, null, 2) + '\n');
  fs.writeFileSync(path.join(out, stem + '.txt'), await page.locator('body').innerText() + '\n');
  currentScenario.observations.push({ name, ...extra, evidence: stem });
  save();
  return record;
}
async function report(page, name, inventory, loss) {
  await page.goto('/reports');
  await expect(kpi(page, 'قيمة المخزون')).toBeVisible();
  const displayedInventory = await kpi(page, 'قيمة المخزون').innerText();
  const displayedLoss = await kpi(page, 'خسائر الهالك').innerText();
  const observation = { expectedInventory: inventory, inventory: numeric(displayedInventory), displayedInventory, expectedLoss: loss, loss: numeric(displayedLoss), displayedLoss };
  observation.inventoryPass = observation.inventory === inventory;
  observation.lossPass = observation.loss === loss;
  await evidence(page, name, observation);
  return observation;
}
async function shop(id) {
  currentScenario = { id, status: 'running', observations: [] };
  results.scenarios.push(currentScenario);
  save();
  const context = await browser.newContext({ baseURL: `http://127.0.0.1:${port}`, locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1440, height: 1100 }, serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1' && u.port === String(port)) return route.continue();
    results.blockedRequests.push({ scenario: id, origin: u.origin, path: u.pathname });
    return route.abort();
  });
  const page = await context.newPage();
  currentPage = page;
  const scenario = currentScenario;
  scenario.storageAudit = [];
  const cdp = await context.newCDPSession(page);
  await cdp.send('DOMStorage.enable');
  for (const event of ['domStorageItemAdded', 'domStorageItemUpdated', 'domStorageItemRemoved', 'domStorageItemsCleared']) {
    cdp.on('DOMStorage.' + event, payload => {
      if (payload.key && !keys.includes(payload.key)) return;
      let records;
      try { records = JSON.parse(payload.newValue || 'null'); } catch {}
      scenario.storageAudit.push({ event, key: payload.key || null, at: new Date().toISOString(), count: Array.isArray(records) ? records.length : null, records: Array.isArray(records) ? records.map(x => ({ id: x.id, name: x.name || x.productName, productId: x.productId, quantity: x.quantity, remainingQty: x.remainingQty, costPrice: x.costPrice, totalLoss: x.totalLoss, paidAmount: x.paidAmount, totalAmount: x.totalAmount, subType: x.subType, amount: x.amount })) : undefined });
    });
  }
  page.setDefaultTimeout(20000);
  page.on('response', async res => {
    if (res.url().endsWith('.js') && res.status() === 200) {
      try { results.scriptAssets[new URL(res.url()).pathname] = crypto.createHash('sha256').update(await res.body()).digest('hex'); } catch {}
    }
  });
  page.on('pageerror', e => { (currentScenario.pageErrors ??= []).push(e.message); });
  await page.goto('/login');
  await expect(page.getByTestId('setup-password')).toBeVisible();
  const initial = await dump(page);
  for (const [key, records] of Object.entries(initial)) if (Array.isArray(records)) expect(records, `${key} fresh`).toEqual([]);
  // Ephemeral synthetic owner credential deliberately excluded from persisted evidence.
  const password = crypto.randomBytes(16).toString('hex') + '!Qa';
  await page.getByTestId('setup-password').fill(password);
  await page.getByTestId('setup-confirm').fill(password);
  await page.getByTestId('setup-submit').click();
  await expect(page).not.toHaveURL(/\/login$/);
  await page.goto('/damaged');
  await expect(page.getByText('0 عنصر مسجل', { exact: true })).toBeVisible();
  await evidence(page, 'clean-zero-count', { setup: 'Normal first-run owner setup; no seeded user or imported backup' });
  await page.reload();
  await expect(page.getByText('0 عنصر مسجل', { exact: true })).toBeVisible();
  const reloaded = await dump(page);
  for (const records of Object.values(reloaded)) if (Array.isArray(records)) expect(records).toEqual([]);
  await report(page, 'clean-report-reload', 0, 0);
  await page.goto('/suppliers');
  await page.getByRole('button', { name: 'إضافة مورد', exact: true }).click();
  const supplierDialog = page.getByRole('dialog');
  await field(supplierDialog, 'اسم المورد *').fill('مورد اختبار اصطناعي');
  await supplierDialog.getByRole('button', { name: 'إضافة', exact: true }).click();
  await expect(supplierDialog).toHaveCount(0);
  await page.goto('/wallets');
  await page.getByRole('button', { name: 'إيداع', exact: true }).first().click();
  const depositDialog = page.getByRole('dialog');
  await field(depositDialog, 'المبلغ (ج.م)').fill('200000');
  await field(depositDialog, 'السبب / البيان').fill('تمويل اصطناعي معزول لاختبار شراء المخزون');
  await depositDialog.getByRole('button', { name: 'تأكيد', exact: true }).click();
  await expect(depositDialog).toHaveCount(0);
  return { page, context };
}
async function createAccessory(page, name, quantity, cost, sale = 1000) {
  await page.goto('/mobiles/accessories');
  await page.getByRole('button', { name: 'إضافة منتج', exact: true }).click();
  const modal = page.locator('div').filter({ has: page.getByRole('heading', { name: 'إضافة منتج', exact: true }) }).filter({ has: page.getByRole('button', { name: 'إضافة المنتج', exact: true }) }).last();
  await field(modal, 'التصنيف', 'select').selectOption({ label: 'كابلات' });
  await field(modal, 'اسم المنتج').fill(name);
  await field(modal, 'الكمية').fill(String(quantity));
  await field(modal, 'تكلفة الشراء').fill(String(cost));
  await field(modal, 'سعر البيع').fill(String(sale));
  await modal.getByRole('button', { name: 'إضافة المنتج', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'إضافة منتج', exact: true })).toHaveCount(0);
  const state = await dump(page);
  const product = state.gx_mobile_accessories_v1.find(x => x.name === name);
  expect(product, 'UI-created accessory persisted').toBeTruthy();
  return product;
}
async function editAccessory(page, name, values) {
  await page.goto('/mobiles/accessories');
  // Table display is the ordinary default; use public per-row Edit action.
  const row = page.getByRole('row').filter({ hasText: name });
  await row.getByTitle('تعديل', { exact: true }).click();
  const modal = page.locator('div').filter({ has: page.getByRole('heading', { name: 'تعديل المنتج', exact: true }) }).filter({ has: page.getByRole('button', { name: 'حفظ التعديلات', exact: true }) }).last();
  for (const [key, value] of Object.entries(values)) await field(modal, key).fill(String(value));
  await modal.getByRole('button', { name: 'حفظ التعديلات', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'تعديل المنتج', exact: true })).toHaveCount(0);
}
async function purchase(page, lines, total) {
  await page.goto('/purchase-invoices');
  await page.getByRole('button', { name: 'فاتورة جديدة', exact: true }).click();
  let modal = page.getByRole('heading', { name: 'فاتورة جديدة — 1/3', exact: true }).locator('xpath=../..');
  const supplier = modal.getByPlaceholder('اسم المورد', { exact: true });
  if (await supplier.count()) await supplier.fill('مورد اختبار اصطناعي');
  else await field(modal, 'المورد \*', 'select').selectOption({ index: 1 });
  await modal.getByRole('button', { name: 'التالي', exact: true }).click();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], n = i + 1;
    if (i) await page.getByRole('button', { name: '+ بند جديد', exact: true }).click();
    if (line.productId) await page.getByLabel(`ربط بند ${n} بصنف مخزّن`, { exact: true }).selectOption(line.productId);
    else await page.getByLabel(`اسم المنتج في البند ${n}`, { exact: true }).fill(line.name);
    await page.getByLabel(`الكمية في البند ${n}`, { exact: true }).fill(String(line.quantity));
    await page.getByLabel(`السعر في البند ${n}`, { exact: true }).fill(String(line.cost));
  }
  await page.getByRole('button', { name: 'التالي', exact: true }).click();
  modal = page.getByRole('heading', { name: 'فاتورة جديدة — 3/3', exact: true }).locator('xpath=../..');
  await field(modal, 'المبلغ المدفوع الآن').fill(String(total));
  await modal.getByRole('button', { name: 'حفظ', exact: true }).click();
  await page.getByRole('button', { name: 'تأكيد وحفظ الفاتورة', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'مراجعة أثر المخزون قبل الحفظ', exact: true })).toHaveCount(0);
  await expect.poll(async () => (await dump(page)).gx_wallet_transactions.filter(x => x.subType === 'purchase_payment' && x.amount === total).length).toBe(1);
}
async function core() {
  const { page, context } = await shop('core-paid-writeoff');
  const product = await createAccessory(page, 'كابل اختبار مدفوع', 0, 25000, 30000);
  await purchase(page, [{ productId: product.id, quantity: 4, cost: 25000 }], 100000);
  await evidence(page, 'paid-purchase-invoice', { expectedTotal: 100000, expectedPaid: 100000, expectedRemaining: 0 });
  await page.goto('/mobiles/accessories');
  await evidence(page, 'stock-four', { expectedQuantity: 4, expectedUnitCost: 25000, independentValue: 4 * 25000 });
  await report(page, 'paid-stock-kpi', 100000, 0);
  await page.goto('/damaged');
  await expect(page.getByText('0 عنصر مسجل', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'إضافة هالك', exact: true }).click();
  const modal = page.locator('div').filter({ has: page.getByRole('heading', { name: 'إضافة عنصر هالك', exact: true }) }).filter({ has: page.getByRole('button', { name: 'إضافة الهالك', exact: true }) }).last();
  const older = new Date(); older.setUTCMonth(older.getUTCMonth() - 1); older.setUTCDate(15);
  const damageDate = older.toISOString().slice(0, 10);
  await field(modal, 'التاريخ').fill(damageDate);
  await field(modal, 'المنتج \(اختر من المخزون للخصم التلقائي\)', 'select').selectOption(product.id);
  await field(modal, 'الكمية').fill('2');
  expect(await field(modal, 'سعر التكلفة \(ج.م\)').inputValue()).toBe('25000');
  await modal.getByPlaceholder('سبب الهلاك أو التلف...').fill('سجل اختبار اصطناعي موثق؛ تلف وحدتين؛ لا يمثل بيانات عميل');
  await page.screenshot({ path: path.join(out, 'core-paid-writeoff-public-ui-before-save.png'), fullPage: true });
  await modal.getByRole('button', { name: 'إضافة الهالك', exact: true }).click();
  await expect(page.getByText('1 عنصر مسجل', { exact: true })).toBeVisible();
  const damaged = await evidence(page, 'genuine-writeoff-created', { damageDate, expectedLoss: 50000, expectedCount: 1, entry: 'Public Damaged Items UI selected actual inventory product; quantity 2 at automatic unit cost 25000' });
  expect(damaged.state.gx_damaged_items_v1).toHaveLength(1);
  expect(damaged.state.gx_damaged_items_v1[0]).toMatchObject({ productId: product.id, quantity: 2, costPrice: 25000, totalLoss: 50000, date: damageDate });
  expect(damaged.state.gx_mobile_accessories_v1.find(x => x.id === product.id).quantity).toBe(2);
  await page.goto('/mobiles/accessories');
  await evidence(page, 'stock-two-after-damage', { expectedQuantity: 2, expectedUnitCost: 25000, independentValue: 2 * 25000 });
  await report(page, 'damage-default-month', 50000, 0);
  for (const [period, expected] of [['اليوم', 0], ['هذا الشهر', 0], ['هذا العام', 50000], ['الكل', 50000]]) {
    await page.getByRole('button', { name: period, exact: true }).click();
    const actual = numeric(await kpi(page, 'خسائر الهالك').innerText());
    await evidence(page, 'period-' + ({ 'اليوم': 'today', 'هذا الشهر': 'month', 'هذا العام': 'year', 'الكل': 'all' }[period]), { period, expectedLoss: expected, loss: actual, pass: actual === expected, inventory: numeric(await kpi(page, 'قيمة المخزون').innerText()) });
  }
  const retained = JSON.stringify((await dump(page)).gx_damaged_items_v1);
  await page.reload();
  await page.getByRole('button', { name: 'هذا العام', exact: true }).click();
  expect(JSON.stringify((await dump(page)).gx_damaged_items_v1)).toBe(retained);
  await evidence(page, 'reload-retains-real-50000', { expectedLoss: 50000, loss: numeric(await kpi(page, 'خسائر الهالك').innerText()), inventory: numeric(await kpi(page, 'قيمة المخزون').innerText()), recordsUnchanged: true });
  currentScenario.status = 'completed'; save(); await context.close();
}
async function zeroAndMissing() {
  const { page, context } = await shop('zero-versus-missing');
  const zero = await createAccessory(page, 'دفعة مجانية اختبار', 0, 888, 1000);
  await purchase(page, [{ productId: zero.id, quantity: 5, cost: 0 }, { name: 'خدمة اختبار مستقلة', quantity: 1, cost: 1 }], 1);
  await evidence(page, 'zero-cost-receipt', { note: 'Invoice UI rejects a zero-total invoice, so a separate unlinked 1 EGP service allows the free stock receipt; service has no inventory quantity.' });
  const zeroState = await dump(page);
  const zp = zeroState.gx_mobile_accessories_v1.find(x => x.id === zero.id);
  expect(zp.quantity).toBe(5); expect(zp.newCostPrice).toBe(888);
  expect(zeroState.gx_product_batches_v1.filter(x => x.productId === zero.id && x.remainingQty > 0)).toMatchObject([{ costPrice: 0, remainingQty: 5 }]);
  await report(page, 'active-zero-batch-kpi', 0, 0);
  const missing = await createAccessory(page, 'رصيد يدوي بدون دفعة اختبار', 0, 250, 400);
  await editAccessory(page, missing.name, { 'الكمية': 2 });
  const state = await dump(page);
  expect(state.gx_product_batches_v1.filter(x => x.productId === missing.id)).toEqual([]);
  expect(state.gx_mobile_accessories_v1.find(x => x.id === missing.id).quantity).toBe(2);
  await evidence(page, 'ordinary-missing-batch-stock', { method: 'Create with zero opening quantity then public Edit quantity to 2; app makes no opening FIFO batch on edit.', fallbackCost: 250, quantity: 2, expectedValue: 500 });
  await report(page, 'missing-fallback-plus-zero', 500, 0);
  await page.reload();
  await evidence(page, 'zero-missing-reload', { expectedInventory: 500, inventory: numeric(await kpi(page, 'قيمة المخزون').innerText()) });
  currentScenario.status = 'completed'; save(); await context.close();
}
async function mixed() {
  const { page, context } = await shop('mixed-fifo-precision');
  const a = await createAccessory(page, 'تكاليف مختلطة اختبار', 0, 999, 1200);
  const b = await createAccessory(page, 'تكلفة مساندة اختبار', 0, 50, 100);
  await purchase(page, [{ productId: a.id, quantity: 2, cost: 100 }, { productId: a.id, quantity: 1, cost: 200 }, { productId: b.id, quantity: 2, cost: 50 }], 500);
  await evidence(page, 'mixed-paid-invoice', { independentCalculation: '2*100 + 1*200 + 2*50 = 500', expectedTotal: 500 });
  await report(page, 'mixed-value-kpi', 500, 0);
  await page.reload();
  await evidence(page, 'mixed-value-reload', { expectedInventory: 500, inventory: numeric(await kpi(page, 'قيمة المخزون').innerText()) });
  currentScenario.status = 'completed'; save(); await context.close();
}
(async () => {
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  for (const run of [core, zeroAndMissing, mixed]) {
    console.log(`${label}: starting ${run.name}`);
    try { await run(); console.log(`${label}: completed ${run.name}`); }
    catch (e) {
      if (currentScenario) { currentScenario.status = 'harness-error'; currentScenario.error = e.stack; }
      console.error(`${label}: ${run.name}: ${e.message}`);
      if (currentPage && !currentPage.isClosed()) { try { await evidence(currentPage, 'ERROR', { error: e.message }); } catch {} }
      save();
      break;
    }
  }
  results.finishedAt = new Date().toISOString(); save();
  await browser.close(); await new Promise(resolve => server.close(resolve));
  if (results.scenarios.some(x => x.status !== 'completed')) process.exitCode = 1;
})().catch(async e => { console.error(e); results.fatalError = e.stack; save(); if (browser) await browser.close(); server.close(); process.exitCode = 1; });
