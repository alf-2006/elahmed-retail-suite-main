#!/usr/bin/env node
// F-24 final FIFO compiled-WEB acceptance. Derived from f24-web/business-ui.cjs.
// All account/business writes use ordinary UI; evaluate is read-only. No profile export.
const { chromium, expect: baseExpect } = require('/home/ubuntu/retail-dec/f24-pr/node_modules/@playwright/test');
const expect = baseExpect.configure({ timeout: 45000 });
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = process.env.F24_RUNTIME || '/home/ubuntu/retail-dec/f24-fifo-web-runtime';
const run = path.join(root, 'after');
const www = path.join(run, 'www');
const out = path.join(run, 'evidence');
const port = Number(process.argv[2] || 5054);
fs.mkdirSync(out, { recursive: true });
const sourceSha = fs.readFileSync(path.join(run, 'source-sha.txt'), 'utf8').trim();
const result = { sourceSha, startedAt: new Date().toISOString(), method: 'Fresh ordinary first-run owner. All business/account writes via public UI; read-only business-store projections, passive CDP counts, no raw profile/database export.', status: 'running', scriptAssets: {}, observations: [], storageAudit: [], pageErrors: [], blockedRequests: [] };
const save = () => fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(result, null, 2) + '\n');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, `http://127.0.0.1:${port}`).pathname);
  let file = path.join(www, name);
  if (!file.startsWith(www + '/')) return res.writeHead(403).end();
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(www, 'index.html');
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
const keys = ['gx_products', 'gx_mobiles_v2', 'gx_mobile_accessories_v1', 'gx_product_batches_v1', 'gx_damaged_items_v1', 'gx_sales_v2', 'gx_purchase_invoices', 'gx_stock_movements_v2', 'gx_devices_v2', 'gx_computers_v2', 'gx_cars', 'gx_car_oils', 'gx_car_spare_parts', 'gx_used_devices_v1', 'gx_warehouse_items', 'gx_computer_accessories_v1', 'gx_device_accessories_v1', 'gx_mobile_spare_parts_v1', 'gx_computer_spare_parts_v1', 'gx_device_spare_parts_v1', 'gx_returns_v2', 'gx_expenses_v1', 'gx_other_revenue_v1', 'gx_maintenance_orders_v1', 'gx_installments_v1', 'gx_repairs', 'gx_customers', 'gx_suppliers', 'gx_supplier_transactions', 'gx_wallet_transactions'];
let browser, context, page, productId, batchId, invoiceId, damageId, ownerUsername, ownerPassword;
const productName = 'كابل قبول FIFO مدفوع';
const field = (scope, text, tag = 'input') => scope.locator('label').and(scope.getByText(text, { exact: true })).locator('..').locator(tag);
const kpi = (p, text) => p.getByText(text, { exact: true }).locator('xpath=..').locator('p.tabular-nums');
const numeric = s => Number(s.replace(/[٠-٩]/g, x => String('٠١٢٣٤٥٦٧٨٩'.indexOf(x))).replace(/٬/g, '').replace(/٫/g, '.').replace(/[^0-9.\-]/g, ''));
const read = p => p.evaluate(names => Object.fromEntries(names.map(k => [k, JSON.parse(localStorage.getItem(k) || '[]')])), keys);
const pick = (obj, names) => Object.fromEntries(names.filter(k => obj[k] !== undefined).map(k => [k, obj[k]]));
function compact(s) {
  return {
    storeCounts: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Array.isArray(v) ? v.length : 'not-array'])),
    products: s.gx_mobile_accessories_v1.map(x => pick(x, ['id', 'name', 'quantity', 'newCostPrice', 'costPrice', 'updatedAt'])),
    batches: s.gx_product_batches_v1.map(x => pick(x, ['id', 'productId', 'productName', 'quantity', 'remainingQty', 'costPrice', 'purchaseDate', 'invoiceId', 'purchaseInvoiceId', 'createdAt', 'updatedAt'])),
    documents: s.gx_damaged_items_v1.map(x => pick(x, ['id', 'productId', 'productName', 'quantity', 'costPrice', 'totalLoss', 'date', 'reason', 'stockEffect'])),
    invoices: s.gx_purchase_invoices.map(x => pick(x, ['id', 'invoiceNumber', 'totalAmount', 'paidAmount', 'remaining', 'status', 'items'])),
    movements: s.gx_stock_movements_v2.map(x => pick(x, ['id', 'productId', 'type', 'quantityChange', 'previousQuantity', 'newQuantity', 'referenceId', 'reason', 'timestamp'])),
    payments: s.gx_wallet_transactions.filter(x => x.subType === 'purchase_payment').map(x => pick(x, ['id', 'subType', 'amount', 'reference', 'date', 'type'])),
  };
}
async function evidence(name, details = {}, screenshot = true) {
  const proof = { name, capturedAt: new Date().toISOString(), url: page.url(), ...details, business: compact(await read(page)) };
  if (screenshot) {
    await page.screenshot({ path: path.join(out, name + '.png'), fullPage: true });
    fs.writeFileSync(path.join(out, name + '.txt'), await page.locator('body').innerText() + '\n');
  }
  fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify(proof, null, 2) + '\n');
  result.observations.push({ name, ...details, screenshot }); save(); return proof;
}
async function report(name, inventory, loss, screenshot = true) {
  await page.goto('/reports');
  await expect(kpi(page, 'قيمة المخزون')).toBeVisible();
  await page.getByRole('button', { name: 'الكل', exact: true }).click();
  const actualInventory = numeric(await kpi(page, 'قيمة المخزون').innerText());
  const actualLoss = numeric(await kpi(page, 'خسائر الهالك').innerText());
  await evidence(name, { expectedInventory: inventory, inventory: actualInventory, expectedLoss: loss, loss: actualLoss, period: 'All' }, screenshot);
  assert.equal(actualInventory, inventory, name + ': displayed inventory');
  assert.equal(actualLoss, loss, name + ': displayed loss');
}
async function checkState(name, quantity, damageQty, loss, screenshot = false) {
  const s = await read(page);
  const p = s.gx_mobile_accessories_v1.find(x => x.id === productId);
  const batches = s.gx_product_batches_v1.filter(x => x.productId === productId);
  const d = s.gx_damaged_items_v1.find(x => x.id === damageId);
  await evidence(name, { expectedOnHand: quantity, onHand: p?.quantity, expectedFifoRemaining: quantity, fifoRemaining: batches.reduce((sum, x) => sum + x.remainingQty, 0), expectedDocumentQuantity: damageQty, expectedLoss: loss }, screenshot);
  assert.equal(p.quantity, quantity, name + ': on-hand');
  assert.equal(batches.length, 1, name + ': same sole lot');
  assert.equal(batches[0].id, batchId, name + ': same original lot ID');
  assert.equal(batches[0].quantity, 4, name + ': original lot total');
  assert.equal(batches[0].remainingQty, quantity, name + ': FIFO remaining');
  assert.equal(batches[0].costPrice, 25000, name + ': original lot cost');
  if (damageQty) {
    assert(d, name + ': same document');
    assert.equal(d.productId, productId);
    assert.equal(d.quantity, damageQty);
    assert.equal(d.totalLoss, loss);
    assert.deepEqual(d.stockEffect, { version: 1, productId, quantity: damageQty, allocations: [{ batchId, quantity: damageQty, costPrice: 25000 }], unbatchedQuantity: 0 });
  } else assert.equal(s.gx_damaged_items_v1.length, 0, name + ': no document after deletion');
}
async function newTabReopen() {
  const previous = page;
  page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.goto('/damaged');
  await expect(page.getByTestId('login-password')).toBeVisible();
  await expect(page.getByTestId('session-scope-notice')).toBeVisible();
  await page.getByTestId('login-username').fill(ownerUsername);
  await page.getByTestId('login-password').fill(ownerPassword);
  await page.getByTestId('login-submit').click();
  await expect(page).not.toHaveURL(/\/login$/);
  await page.goto('/damaged');
  await expect(page.getByRole('heading', { name: 'الهالك والتلف', exact: true })).toBeVisible();
  await previous.close();
}
(async () => {
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  context = await browser.newContext({ baseURL: `http://127.0.0.1:${port}`, locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1440, height: 1100 }, serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1' && u.port === String(port)) return route.continue();
    result.blockedRequests.push({ origin: u.origin, path: u.pathname }); return route.abort();
  });
  const pendingAssets = new Set();
  context.on('response', res => {
    if (new URL(res.url()).pathname.endsWith('.js') && res.status() === 200) {
      const job = res.body().then(body => { result.scriptAssets[new URL(res.url()).pathname] = crypto.createHash('sha256').update(body).digest('hex'); }).catch(() => {});
      pendingAssets.add(job); job.finally(() => pendingAssets.delete(job));
    }
  });
  context.on('page', p => p.on('pageerror', e => result.pageErrors.push(e.message)));
  page = await context.newPage(); page.setDefaultTimeout(20000);
  const cdp = await context.newCDPSession(page); await cdp.send('DOMStorage.enable');
  for (const event of ['domStorageItemAdded', 'domStorageItemUpdated', 'domStorageItemRemoved', 'domStorageItemsCleared']) cdp.on('DOMStorage.' + event, payload => {
    if (payload.key && !keys.includes(payload.key)) return;
    let data; try { data = JSON.parse(payload.newValue || 'null'); } catch {}
    result.storageAudit.push({ event, key: payload.key || null, at: new Date().toISOString(), count: Array.isArray(data) ? data.length : null });
  });
  console.log('Starting fresh ordinary owner setup');
  await page.goto('/login');
  await expect(page.getByTestId('setup-password')).toBeVisible();
  for (const [key, rows] of Object.entries(await read(page))) assert.deepEqual(rows, [], key + ': fresh business store');
  ownerUsername = await page.locator('span.font-mono.font-bold').innerText();
  const password = crypto.randomBytes(16).toString('hex') + '!Qa';
  ownerPassword = password;
  await page.getByTestId('setup-password').fill(password); await page.getByTestId('setup-confirm').fill(password); await page.getByTestId('setup-submit').click();
  await expect(page).not.toHaveURL(/\/login$/);
  await page.goto('/damaged'); await expect(page.getByText('0 عنصر مسجل', { exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByText('0 عنصر مسجل', { exact: true })).toBeVisible();
  for (const [key, rows] of Object.entries(await read(page))) assert.deepEqual(rows, [], key + ': clean after owner and reload');
  await report('01-fresh-clean-report', 0, 0);
  await page.goto('/suppliers'); await page.getByRole('button', { name: 'إضافة مورد', exact: true }).click();
  let modal = page.getByRole('dialog'); await field(modal, 'اسم المورد *').fill('مورد قبول اصطناعي'); await modal.getByRole('button', { name: 'إضافة', exact: true }).click(); await expect(modal).toHaveCount(0);
  await page.goto('/wallets'); await page.getByRole('button', { name: 'إيداع', exact: true }).first().click(); modal = page.getByRole('dialog');
  await field(modal, 'المبلغ (ج.م)').fill('200000'); await field(modal, 'السبب / البيان').fill('تمويل اصطناعي معزول لاختبار FIFO؛ لا دفع حقيقي'); await modal.getByRole('button', { name: 'تأكيد', exact: true }).click(); await expect(modal).toHaveCount(0);
  await page.goto('/mobiles/accessories'); await page.getByRole('button', { name: 'إضافة منتج', exact: true }).click();
  modal = page.getByRole('heading', { name: 'إضافة منتج', exact: true }).locator('xpath=../..');
  await field(modal, 'التصنيف', 'select').selectOption({ label: 'كابلات' }); await field(modal, 'اسم المنتج').fill(productName); await field(modal, 'الكمية').fill('0'); await field(modal, 'تكلفة الشراء').fill('25000'); await field(modal, 'سعر البيع').fill('30000'); await modal.getByRole('button', { name: 'إضافة المنتج', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'إضافة منتج', exact: true })).toHaveCount(0);
  productId = (await read(page)).gx_mobile_accessories_v1.find(x => x.name === productName).id;
  console.log('Creating linked fully-paid receipt: 4 x 25000');
  await page.goto('/purchase-invoices'); await page.getByRole('button', { name: 'فاتورة جديدة', exact: true }).click();
  modal = page.getByRole('heading', { name: 'فاتورة جديدة — 1/3', exact: true }).locator('xpath=../..');
  const supplier = modal.getByPlaceholder('اسم المورد', { exact: true });
  if (await supplier.count()) await supplier.fill('مورد قبول اصطناعي'); else await field(modal, 'المورد *', 'select').selectOption({ index: 1 });
  await modal.getByRole('button', { name: 'التالي', exact: true }).click();
  await page.getByLabel('ربط بند 1 بصنف مخزّن', { exact: true }).selectOption(productId); await page.getByLabel('الكمية في البند 1', { exact: true }).fill('4'); await page.getByLabel('السعر في البند 1', { exact: true }).fill('25000'); await page.getByRole('button', { name: 'التالي', exact: true }).click();
  modal = page.getByRole('heading', { name: 'فاتورة جديدة — 3/3', exact: true }).locator('xpath=../..'); await field(modal, 'المبلغ المدفوع الآن').fill('100000'); await modal.getByRole('button', { name: 'حفظ', exact: true }).click(); await page.getByRole('button', { name: 'تأكيد وحفظ الفاتورة', exact: true }).click(); await expect(page.getByRole('heading', { name: 'مراجعة أثر المخزون قبل الحفظ', exact: true })).toHaveCount(0);
  await expect.poll(async () => (await read(page)).gx_wallet_transactions.filter(x => x.subType === 'purchase_payment' && x.amount === 100000).length).toBe(1);
  let s = await read(page); const invoice = s.gx_purchase_invoices[0]; invoiceId = invoice.id; batchId = s.gx_product_batches_v1.find(x => x.productId === productId).id;
  assert.equal(invoice.status, 'paid'); assert.equal(invoice.paidAmount, 100000); assert.equal(invoice.remaining, 0); assert.equal(s.gx_wallet_transactions.filter(x => x.subType === 'purchase_payment' && x.reference === invoiceId && x.amount === 100000).length, 1);
  await evidence('02-fully-paid-linked-invoice', { expectedTotal: 100000, expectedPaid: 100000, expectedRemaining: 0, invoiceId, productId, batchId });
  await page.goto('/mobiles/accessories'); await expect(page.getByRole('row').filter({ hasText: productName })).toBeVisible(); await checkState('03-received-stock-and-fifo-four', 4, 0, 0, true); await report('04-paid-inventory-100000', 100000, 0, false);
  console.log('Saving official stock-linked writeoff quantity 2');
  await page.goto('/damaged'); await page.getByRole('button', { name: 'إضافة هالك', exact: true }).click();
  modal = page.getByRole('heading', { name: 'إضافة عنصر هالك', exact: true }).locator('xpath=../..');
  await field(modal, 'المنتج (اختر من المخزون للخصم التلقائي)', 'select').selectOption(productId); await field(modal, 'الكمية').fill('2'); assert.equal(await field(modal, 'سعر التكلفة (ج.م)').inputValue(), '25000');
  await modal.getByPlaceholder('سبب الهلاك أو التلف...').fill('اختبار قبول اصطناعي: تلف وحدتين من دفعة شراء مدفوعة؛ ليس بيانات عميل');
  await evidence('05-official-linked-form-before-save', { expectedLoss: 50000, selectedProductId: productId });
  await modal.getByRole('button', { name: 'إضافة الهالك', exact: true }).click(); await expect(page.getByText('1 عنصر مسجل', { exact: true })).toBeVisible();
  damageId = (await read(page)).gx_damaged_items_v1[0].id;
  await checkState('06-writeoff-stock-and-fifo-two', 2, 2, 50000, true);
  await page.reload(); await expect(page.getByText('1 عنصر مسجل', { exact: true })).toBeVisible(); await checkState('07-writeoff-reload-retained', 2, 2, 50000);
  await report('08-writeoff-report-after-reload', 50000, 50000);
  await newTabReopen(); await checkState('09-writeoff-new-tab-retained', 2, 2, 50000);
  console.log('Ordinary edit quantity 2 to 1 and verify original-lot restoration');
  await page.getByRole('row').filter({ hasText: productName }).getByTitle('تعديل', { exact: true }).click(); modal = page.getByRole('heading', { name: 'تعديل عنصر هالك', exact: true }).locator('xpath=../..'); await field(modal, 'الكمية').fill('1'); await modal.getByRole('button', { name: 'حفظ التعديل', exact: true }).click(); await expect(page.getByRole('heading', { name: 'تعديل عنصر هالك', exact: true })).toHaveCount(0);
  await checkState('10-edit-restores-original-lot-to-three', 3, 1, 25000, true);
  await page.reload(); await checkState('11-edit-reload-retained', 3, 1, 25000); await report('12-edit-report', 75000, 25000, false);
  await newTabReopen(); await checkState('13-edit-new-tab-retained', 3, 1, 25000);
  console.log('Ordinary full delete and verify same-lot complete restoration');
  await page.getByRole('row').filter({ hasText: productName }).getByTitle('حذف', { exact: true }).click(); await expect(page.getByRole('heading', { name: 'تأكيد الحذف', exact: true })).toBeVisible(); await page.getByRole('button', { name: 'نعم، احذف', exact: true }).click(); await expect(page.getByText('0 عنصر مسجل', { exact: true })).toBeVisible();
  await checkState('14-delete-restores-original-lot-to-four', 4, 0, 0, true);
  await page.reload(); await checkState('15-delete-reload-retained', 4, 0, 0); await newTabReopen(); await checkState('16-delete-new-tab-retained', 4, 0, 0); await report('17-final-report-after-reopen', 100000, 0);
  s = await read(page); const movements = s.gx_stock_movements_v2.filter(x => x.productId === productId && x.referenceId === damageId);
  assert.deepEqual(movements.map(x => [x.previousQuantity, x.quantityChange, x.newQuantity]), [[4, -2, 2], [2, 1, 3], [3, 1, 4]]);
  assert.equal(s.gx_purchase_invoices[0].id, invoiceId); assert.equal(s.gx_wallet_transactions.filter(x => x.subType === 'purchase_payment' && x.reference === invoiceId).length, 1);
  for (const key of ['gx_sales_v2', 'gx_returns_v2', 'gx_expenses_v1', 'gx_other_revenue_v1', 'gx_maintenance_orders_v1', 'gx_installments_v1', 'gx_repairs', 'gx_customers']) assert.deepEqual(s[key], [], 'No unrelated records: ' + key);
  await Promise.all([...pendingAssets]);
  for (const [name, hash] of Object.entries(result.scriptAssets)) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(www, name))).digest('hex'), hash, 'Loaded bundle ' + name);
  assert(Object.keys(result.scriptAssets).length > 40, 'Real compiled application assets loaded'); assert.deepEqual(result.pageErrors, []);
  result.businessIds = { productId, batchId, invoiceId, damageId }; result.scriptAssetsVerified = Object.keys(result.scriptAssets).length; result.status = 'passed'; result.finishedAt = new Date().toISOString(); save();
  console.log('PASS: paid receipt, on-hand/FIFO 4→2→3→4, exact original lot and allocations, movements, reports, reload/new tabs, loaded bundle hashes');
})().catch(async e => {
  result.status = 'failed'; result.error = e.stack; result.finishedAt = new Date().toISOString(); save(); console.error(e.stack);
  if (page && !page.isClosed()) try { await evidence('ERROR', { error: e.message }); } catch {}
  process.exitCode = 1;
}).finally(async () => { if (browser) await browser.close(); await new Promise(resolve => server.close(resolve)); });
