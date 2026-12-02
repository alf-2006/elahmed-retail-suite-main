import { execFileSync } from 'node:child_process';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { sourceFingerprint } from '../docs/qa/dec-2026/f07-browser/source-fingerprint';

const FIRST = 'F07 Normal Flow 15700';
const NEXT = 'F07 Normal Flow 100';
const customerId = (n: number) => `f07-customer-${String(n).padStart(2, '0')}`;
const customerName = (n: number) => `F07 Customer ${String(n).padStart(2, '0')}`;
const receiptNumber = (n: number) => `ACC-${String(n).padStart(6, '0')}`;
const amount = (n: number) => n === 1 ? 15700 : 100;
const total = (n: number) => n ? 15700 + (n - 1) * 100 : 0;

type Sale = {
  id: string; invoiceNumber: string; total: number; paymentMethod: string;
  customerId: string; customerName: string; status: string; voidedAt: string | null;
  items: Array<{ productId: string; qty: number; price: number }>;
};
type CashMovement = {
  id: string; walletId: string; type: string; subType: string; amount: number; reference: string;
};
type StockMovement = {
  id: string; productId: string; type: string; quantityChange: number;
  previousQuantity: number; newQuantity: number; referenceId: string;
};
type State = {
  sales: Sale[]; counter: number; movements: CashMovement[]; ledgerTotal: number;
  inventory: Array<{ id: string; quantity: number }>; stockMovements: StockMovement[];
  cartCount: number; legacySalesCount: number; fixtureMarkerPresent: boolean;
};
type Receipt = { index: number; shownNumber: string; shownAmount: number; shownMethod: string; successText: string; printReceiptText: string; screenshot: string };
type Checkpoint = { label: string; expectedSales: number; state: State; assertions: 'pending' | 'PASS' };

// Read-only, allowlisted projections. Never export users, credentials, session state,
// raw storage, stack traces or a browser profile. No persistence monkey-patching.
async function readState(page: Page): Promise<State> {
  return page.evaluate(() => {
    const parse = <T,>(key: string, fallback: T): T => JSON.parse(localStorage.getItem(key) ?? JSON.stringify(fallback)) as T;
    const sales = parse<Sale[]>('gx_sales_v2', []).map(s => ({
      id: s.id, invoiceNumber: s.invoiceNumber, total: s.total, paymentMethod: s.paymentMethod,
      customerId: s.customerId, customerName: s.customerName, status: s.status, voidedAt: s.voidedAt,
      items: s.items.map(i => ({ productId: i.productId, qty: i.qty, price: i.price })),
    })).sort((a, b) => a.invoiceNumber.localeCompare(b.invoiceNumber));
    const movements = parse<CashMovement[]>('gx_wallet_transactions', []).map(m => ({
      id: m.id, walletId: m.walletId, type: m.type, subType: m.subType, amount: m.amount, reference: m.reference,
    })).sort((a, b) => a.id.localeCompare(b.id));
    const stockMovements = parse<StockMovement[]>('gx_stock_movements_v2', []).map(m => ({
      id: m.id, productId: m.productId, type: m.type, quantityChange: m.quantityChange,
      previousQuantity: m.previousQuantity, newQuantity: m.newQuantity, referenceId: m.referenceId,
    })).sort((a, b) => a.id.localeCompare(b.id));
    return {
      sales, counter: Number(localStorage.getItem('gx_invoice_counter_sales') ?? 0), movements,
      ledgerTotal: movements.filter(m => m.walletId === 'wallet_cash').reduce((sum, m) => sum + (['withdrawal', 'transfer_out'].includes(m.type) ? -m.amount : m.amount), 0),
      inventory: parse<Array<{ id: string; quantity: number }>>('gx_mobiles_v2', []).map(p => ({ id: p.id, quantity: p.quantity })).sort((a, b) => a.id.localeCompare(b.id)),
      stockMovements, cartCount: parse<unknown[]>('gx_current_cart', []).length,
      legacySalesCount: parse<unknown[]>('elahmed_sales', []).length,
      fixtureMarkerPresent: localStorage.getItem('__playwright_seed_applied__') !== null,
    };
  });
}

function assertState(state: State, count: number, receipts: Receipt[], durableIds: Map<number, string>) {
  expect(state.sales).toHaveLength(count);
  expect(state.counter).toBe(count);
  expect(state.sales.map(s => s.invoiceNumber)).toEqual(Array.from({ length: count }, (_, i) => receiptNumber(i + 1)));
  expect(new Set(state.sales.map(s => s.id)).size).toBe(count);
  expect(state.sales.reduce((sum, s) => sum + s.total, 0)).toBe(total(count));
  expect(state.ledgerTotal).toBe(total(count));
  expect(state.movements).toHaveLength(count);
  expect(new Set(state.movements.map(m => m.id)).size).toBe(count);
  expect(state.stockMovements).toHaveLength(count);
  expect(new Set(state.stockMovements.map(m => m.id)).size).toBe(count);
  expect(state.inventory).toEqual([{ id: 'f07-first', quantity: count ? 0 : 1 }, { id: 'f07-next', quantity: 12 - Math.max(count - 1, 0) }]);
  expect(state.cartCount).toBe(0);
  expect(state.legacySalesCount).toBe(0);
  expect(state.fixtureMarkerPresent).toBe(false);
  for (let index = 1; index <= count; index++) {
    const sale = state.sales[index - 1];
    expect(sale.id).not.toBe('');
    if (!durableIds.has(index)) durableIds.set(index, sale.id);
    expect(sale.id).toBe(durableIds.get(index));
    expect(sale).toMatchObject({ invoiceNumber: receipts[index - 1].shownNumber, total: amount(index), paymentMethod: 'cash', customerId: customerId(index), customerName: customerName(index), status: 'active', voidedAt: null });
    expect(sale.items).toEqual([{ productId: index === 1 ? 'f07-first' : 'f07-next', qty: 1, price: amount(index) }]);
    const cash = state.movements.filter(m => m.reference === sale.id);
    expect(cash).toHaveLength(1);
    expect(cash[0]).toMatchObject({ walletId: 'wallet_cash', type: 'deposit', subType: 'sale_cash', amount: amount(index), reference: sale.id });
    const stock = state.stockMovements.filter(m => m.referenceId === sale.id);
    expect(stock).toHaveLength(1);
    const beforeQty = index === 1 ? 1 : 14 - index;
    expect(stock[0]).toMatchObject({ productId: index === 1 ? 'f07-first' : 'f07-next', type: 'sale', quantityChange: -1, previousQuantity: beforeQty, newQuantity: beforeQty - 1, referenceId: sale.id });
  }
}

test('F07 normal UI: 15700 cash then twelve 100 cash sales; every receipt survives a real profile close/reopen', async ({ playwright, baseURL }) => {
  test.setTimeout(600_000);
  if (!baseURL || new URL(baseURL).hostname !== '127.0.0.1') throw new Error('F07 requires an isolated loopback server.');
  const origin = new URL(baseURL).origin;
  const root = process.env.F07_OUTPUT_DIR || mkdtempSync(join(tmpdir(), 'f07-normal-flow-output-'));
  mkdirSync(root, { recursive: true });
  const profile = await mkdtemp(join(tmpdir(), 'f07-normal-flow-profile-'));
  const password = randomBytes(24).toString('hex');
  const salt = randomBytes(16).toString('base64');
  const passwordHash = pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('base64');
  const permissions = ['dashboard', 'pos', 'sales', 'inventory', 'used', 'stocktake', 'mobiles', 'computers', 'devices', 'cars', 'warehouse', 'maintenance', 'installments', 'expenses', 'damaged', 'otherRevenue', 'returns', 'settings', 'users', 'customers', 'wallets', 'employees', 'suppliers', 'blacklist', 'reminders', 'shiftClosing', 'purchaseInvoices', 'partners'];
  const receipts: Receipt[] = [];
  const checkpoints: Checkpoint[] = [];
  const durableIds = new Map<number, string>();
  let externalRequestsBlocked = 0;
  let confirmationClicks = 0;
  let nextSaleClicks = 0;
  let profileReopens = 0;
  let setupRuns = 0;
  let activeStage = 'setup';
  let result: 'RUNNING' | 'PASS' | 'FAIL' = 'RUNNING';
  const sourceRoot = process.env.F07_APP_ROOT || process.cwd();
  const source = sourceFingerprint(sourceRoot);
  expect(source.appTreeSha256, 'Source must match the pre-build fingerprint').toBe(process.env.F07_EXPECTED_APP_SHA256);
  const sourceCommit = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  let sourceAtEnd: ReturnType<typeof sourceFingerprint> | null = null;
  const persist = () => writeFileSync(join(root, 'normalized-evidence.json'), JSON.stringify({
    schema: 1, label: process.env.F07_LABEL || 'local', sourceCommit, source, sourceAtEnd, result, activeStage,
    scope: { syntheticOnly: true, originalUserCashBookAvailable: false, noProduction: true, compiledWebBundle: true, externalNetworkBlocked: true, errorInjection: false, harnessWritesAfterSetup: 0, setupRuns, confirmationClicks, nextSaleClicks, profileReopens, requestedSales: 13, requestedCashTotal: 16900, browserVersion, serviceWorkers: 'blocked' },
    externalRequestsBlocked, receipts, checkpoints,
  }, null, 2) + '\n');
  const launch = async () => {
    const context = await playwright.chromium.launchPersistentContext(profile, {
      executablePath: process.env.F07_CHROMIUM || '/usr/bin/chromium', headless: true,
      args: ['--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
      locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block',
    });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && ['http:', 'https:'].includes(url.protocol)) return route.continue();
      externalRequestsBlocked++;
      return route.abort('blockedbyclient');
    });
    return context;
  };
  let context = await launch();
  const browserVersion = context.browser()?.version() || 'system Chromium';
  let page = context.pages()[0] || await context.newPage();
  const login = async () => {
    await page.goto(`${origin}/login`);
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await page.getByTestId('login-username').fill('f07-owner');
    await page.getByTestId('login-password').fill(password);
    await page.getByTestId('login-submit').click();
    await expect(page).toHaveURL(`${origin}/`);
    await expect(page.getByTestId('app-sidebar')).toBeVisible();
    await page.goto(`${origin}/pos`);
    await expect(page.getByTestId('app-main')).toBeVisible();
    await expect(page.getByTestId('error-boundary')).toHaveCount(0);
  };
  const checkpoint = async (label: string, count: number, unchangedFrom?: State) => {
    activeStage = label;
    const state = await readState(page);
    const item: Checkpoint = { label, expectedSales: count, state, assertions: 'pending' };
    checkpoints.push(item);
    persist(); // Preserve sanitized observations even when an assertion fails.
    assertState(state, count, receipts, durableIds);
    if (unchangedFrom) expect(state).toEqual(unchangedFrom);
    item.assertions = 'PASS';
    persist();
    console.log(`F07 ${process.env.F07_LABEL || 'local'} ${label}: sales=${state.sales.length}; counter=${state.counter}; ledger=${state.ledgerTotal}`);
    return state;
  };
  try {
    // An inert same-origin setup document prevents the application from running
    // until all synthetic data is installed exactly once. No addInitScript fixture.
    await page.route(`${origin}/__f07_setup__`, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body>F07 isolated setup</body></html>' }));
    await page.goto(`${origin}/__f07_setup__`);
    await page.evaluate(({ passwordHash, salt, permissions, first, next }) => {
      if (localStorage.length !== 0) throw new Error('Fresh persistent profile required.');
      const now = '2026-12-02T06:00:00.000Z';
      const product = (id: string, name: string, salePrice: number, quantity: number) => ({
        id, name, barcode: id, deviceType: 'mobile', category: 'F07', condition: 'new', quantity,
        oldCostPrice: 60, newCostPrice: 60, salePrice, profitMargin: 40, source: 'mobile', brand: 'F07', model: id,
        isArchived: false, deletedAt: null, createdAt: now, updatedAt: now,
      });
      const state: Record<string, unknown> = {
        gx_users: [{ id: 'f07-owner', username: 'f07-owner', password: passwordHash, salt, fullName: 'F07 Synthetic Owner', role: 'owner', permissions, active: true, mustChangePassword: false, createdAt: now, updatedAt: now }],
        gx_mobiles_v2: [product('f07-first', first, 15700, 1), product('f07-next', next, 100, 12)],
        gx_customers: Array.from({ length: 13 }, (_, i) => ({ id: `f07-customer-${String(i + 1).padStart(2, '0')}`, name: `F07 Customer ${String(i + 1).padStart(2, '0')}`, createdAt: now, isArchived: false, deletedAt: null })),
        gx_products: [], gx_sales_v2: [], gx_returns_v2: [], gx_stock_movements_v2: [], gx_audit_logs_v2: [],
        gx_wallets: [{ id: 'wallet_cash', name: 'الصندوق', balance: 0, icon: '', color: '', isDefault: true, createdAt: now }],
        gx_wallet_transactions: [], gx_current_cart: [], gx_held_invoices: [], gx_product_batches_v1: [],
        gx_repairs: [], gx_repair_parts: [], gx_other_revenue_v1: [], gx_maintenance_orders_v1: [],
        app_settings: { companyName: 'F07 Synthetic Normal Flow', branchName: 'F07', blockSaleWithoutStock: true },
        'elahmed-theme': 'light', 'elahmed-lang': 'ar',
      };
      for (const [key, value] of Object.entries(state)) localStorage.setItem(key, JSON.stringify(value));
    }, { passwordHash, salt, permissions, first: FIRST, next: NEXT });
    setupRuns++;
    await page.unroute(`${origin}/__f07_setup__`);
    await login();
    await checkpoint('setup-before-sales', 0);
    for (let index = 1; index <= 13; index++) {
      activeStage = `sale-${index}-UI`;
      await expect(page.getByRole('button', { name: 'عميل نقدي', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'عميل نقدي', exact: true }).click();
      await page.getByPlaceholder('بحث بالاسم أو الهاتف...').fill(customerName(index));
      await page.getByRole('button').filter({ has: page.getByText(customerName(index), { exact: true }) }).click();
      await page.getByText(index === 1 ? FIRST : NEXT, { exact: true }).first().click();
      await page.getByRole('button', { name: /إتمام البيع/ }).click();
      await page.getByLabel('المبلغ المدفوع من العميل').fill(String(amount(index)));
      await page.getByRole('button', { name: /تأكيد الدفع/ }).click();
      confirmationClicks++;
      const success = page.getByRole('region', { name: 'تمت العملية بنجاح' });
      await expect(success).toBeVisible();
      await expect(success.getByText(receiptNumber(index), { exact: true })).toBeVisible();
      await expect(success.getByText('نقدي', { exact: true })).toBeVisible();
      const shownAmount = `${amount(index).toLocaleString('ar-EG')} ج.م`;
      await expect(success.getByText(shownAmount, { exact: true })).toBeVisible();
      const printBody = page.frameLocator('#gx-print-frame').locator('body');
      await expect(printBody).toContainText(receiptNumber(index));
      await expect(printBody).toContainText(customerName(index));
      await expect(printBody).toContainText(amount(index).toFixed(2));
      const printReceiptText = (await printBody.innerText()).replace(/\s+/g, ' ').trim();
      const screenshot = `receipt-${String(index).padStart(2, '0')}.png`;
      await success.screenshot({ path: join(root, screenshot), animations: 'disabled' });
      receipts.push({ index, shownNumber: receiptNumber(index), shownAmount: amount(index), shownMethod: 'cash', successText: (await success.innerText()).replace(/\s+/g, ' ').trim(), printReceiptText, screenshot });
      const confirmed = await checkpoint(`sale-${index}-confirmed`, index);
      await page.getByRole('button', { name: 'بدء بيع جديد', exact: true }).click();
      nextSaleClicks++;
      await expect(page.locator('button[aria-label^="إتمام البيع"]')).toBeVisible();
      // Every sale receives a real OS-process/profile close followed by relaunch.
      // No storageState restore, session write, reseed or recovery is used.
      await context.close();
      context = await launch();
      profileReopens++;
      page = context.pages()[0] || await context.newPage();
      await page.goto(`${origin}/login`);
      await expect(page.getByTestId('login-submit')).toBeVisible();
      await checkpoint(`sale-${index}-reopened-before-login`, index, confirmed);
      await login();
      await checkpoint(`sale-${index}-reopened-after-login`, index, confirmed);
    }
    await page.getByRole('button', { name: 'عرض سجل فواتير نقطة البيع', exact: true }).click();
    await expect(page).toHaveURL(`${origin}/sales`);
    for (let index = 1; index <= 13; index++) {
      await expect(page.getByRole('row').filter({ hasText: receiptNumber(index) })).toBeVisible();
    }
    await checkpoint('final-sales-UI', 13);
    await page.goto(`${origin}/wallets`);
    await expect(page.getByText('إجمالي الرصيد الكلي المتاح', { exact: true })).toBeVisible();
    const balance = page.getByText('إجمالي الرصيد الكلي المتاح', { exact: true }).locator('..').locator('p[dir="ltr"]');
    await expect(balance).toContainText(total(13).toLocaleString('ar-EG'));
    await balance.locator('..').screenshot({ path: join(root, 'final-ledger.png'), animations: 'disabled' });
    await checkpoint('final-ledger-UI', 13);
    sourceAtEnd = sourceFingerprint(sourceRoot);
    expect(sourceAtEnd.appTreeSha256, 'Application content must remain unchanged during the run').toBe(source.appTreeSha256);
    expect(sourceAtEnd.trackedAppFileCount).toBe(source.trackedAppFileCount);
    result = 'PASS';
    activeStage = 'complete';
    persist();
  } catch (error) {
    result = 'FAIL';
    persist();
    throw error;
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});
