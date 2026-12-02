import { expect, test, type Page, type Locator } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loginAsOwner, seedApp } from './support/app';

// Public compiled-site acceptance, not a sale-service/commit-boundary unit test.
// Fixture writes happen once before normal login. Thereafter storage is read-only;
// no source imports, handler calls, print replacement, receipt fabrication or auth dumps.
const root = path.resolve(process.env.F24_APP_ROOT ?? process.cwd());
const output = path.resolve(process.env.F24_EVIDENCE_DIR ?? process.env.F24_OUTPUT_DIR ?? 'test-results/f24/evidence');
const keys = ['gx_sales_v2', 'gx_stock_movements_v2', 'gx_audit_logs_v2', 'gx_wallets',
  'gx_wallet_transactions', 'gx_mobiles_v2', 'gx_product_batches_v1', 'gx_invoice_counter_sales', 'gx_current_cart'];
const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const digits = (value: string) => value.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٬/g, '').replace(/٫/g, '.');
const storage = (page: Page) => page.evaluate(list => Object.fromEntries(list.map(key => [key, localStorage.getItem(key)])), keys);
type State = Awaited<ReturnType<typeof storage>>;
function summary(state: State) {
  const rows = (key: string): Array<Record<string, unknown>> => JSON.parse(state[key] ?? '[]');
  return {
    keyHashes: Object.fromEntries(keys.map(key => [key, sha256(state[key] ?? '<absent>')])),
    invoiceCounter: state.gx_invoice_counter_sales,
    sales: rows('gx_sales_v2').map(s => ({ invoiceNumber: s.invoiceNumber, total: s.total, paymentMethod: s.paymentMethod })),
    movements: rows('gx_stock_movements_v2').length,
    completedAudits: rows('gx_audit_logs_v2').filter(a => a.action === 'sale_completed').length,
    ledger: rows('gx_wallet_transactions').map(t => ({ amount: t.amount, type: t.type, note: t.note, reference: t.reference })),
    stock: rows('gx_mobiles_v2').map(p => ({ quantity: p.quantity })),
    batches: rows('gx_product_batches_v1').map(b => ({ remainingQty: b.remainingQty })),
    cartLines: rows('gx_current_cart').length,
  };
}
async function screenshot(locator: Locator, file: string) {
  await locator.screenshot({ path: path.join(output, file), animations: 'disabled' });
}
async function fixture(page: Page, due: number) {
  await seedApp(page);
  await page.addInitScript(({ due }) => {
    if (localStorage.getItem('__f24_seed__')) return;
    const now = '2026-01-01T00:00:00.000Z';
    localStorage.setItem('gx_mobiles_v2', JSON.stringify([{
      id: 'f24-browser-phone', name: 'F24 synthetic phone', model: 'fixture',
      barcode: 'F240001', category: 'mobiles', source: 'mobile', condition: 'new',
      quantity: 2, salePrice: due, costPrice: 100, newCostPrice: 100,
      supplier: 'fixture', createdAt: now, updatedAt: now, deletedAt: null,
    }]));
    localStorage.setItem('gx_product_batches_v1', JSON.stringify([{
      id: 'f24-browser-batch', productId: 'f24-browser-phone', inventoryType: 'mobiles',
      productName: 'F24 synthetic phone', costPrice: 100, salePrice: due,
      quantity: 2, remainingQty: 2, purchaseDate: now, supplier: 'fixture',
      notes: '', createdAt: now, updatedAt: now,
    }]));
    localStorage.setItem('gx_wallets', JSON.stringify([{
      id: 'f24-browser-cash', name: 'F24 local cash', type: 'cash', balance: 0,
      isDefault: true, createdAt: now, updatedAt: now,
    }]));
    for (const key of ['gx_sales_v2', 'gx_stock_movements_v2', 'gx_audit_logs_v2',
      'gx_wallet_transactions', 'gx_computers_v2', 'gx_devices_v2', 'gx_warehouse_items',
      'gx_customers', 'gx_suppliers', 'gx_returns_v2', 'gx_expenses_v1', 'gx_blacklist']) {
      localStorage.setItem(key, '[]');
    }
    localStorage.setItem('gx_invoice_counter_sales', '7');
    localStorage.setItem('gx_migration_batches_done', 'true');
    localStorage.setItem('__f24_seed__', 'true');
  }, { due });
  await observePrint(page);
}
async function observePrint(page: Page) {
  // Passive DOM/event observation only. Native print and application DOM methods
  // remain untouched. Paper output / operating-system print dialogs are not tested.
  await page.addInitScript(() => {
    const state = { frames: 0, beforePrint: 0 };
    Object.defineProperty(window, '__f24PrintObservation', { value: state });
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof HTMLIFrameElement && node.id === 'gx-print-frame') {
          state.frames += 1;
          node.contentWindow?.addEventListener('beforeprint', () => { state.beforePrint += 1; });
        }
      }
    }).observe(document, { childList: true, subtree: true });
    window.addEventListener('beforeprint', () => { state.beforePrint += 1; });
  });
}
const printObservation = (page: Page) => page.evaluate(() => (window as unknown as {
  __f24PrintObservation?: { frames: number; beforePrint: number };
}).__f24PrintObservation ?? { frames: 0, beforePrint: 0 });
async function payment(page: Page, due: number, addProduct = true) {
  await page.goto('/pos');
  if (addProduct) {
    const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
    await search.fill('F240001');
    await search.press('Enter');
  } else {
    await expect(page.getByRole('list', { name: 'منتجات في السلة' })).toContainText('F24 synthetic phone');
  }
  await page.getByRole('button', { name: /إتمام البيع —/ }).click();
  await expect(page.getByLabel('المبلغ المدفوع من العميل')).toHaveValue(String(due));
}
async function typeTender(page: Page, value: string) {
  const input = page.getByLabel('المبلغ المدفوع من العميل');
  await input.click();
  await input.press('ControlOrMeta+A');
  await input.pressSequentially(value, { delay: 15 });
  await expect(input).toHaveValue(value);
}
async function publicReadback(page: Page, prefix: string, due: number, sold: boolean) {
  await page.goto('/sales');
  if (sold) {
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(page.locator('tbody')).toContainText('ACC-000008');
    await expect(page.locator('tbody')).toContainText(`${due.toFixed(2)} ج.م`);
    await expect(page.locator('tbody')).toContainText('1× F24 synthetic phone');
  } else {
    await expect(page.getByText('لا توجد فواتير', { exact: true })).toBeVisible();
  }
  const sales = await page.locator('table').innerText();
  await screenshot(page.locator('table'), `${prefix}-sales.png`);
  await page.goto('/wallets');
  await expect(page.getByRole('heading', { name: 'F24 local cash' })).toBeVisible();
  const statement = page.getByRole('button', { name: /كشف الحساب/ });
  await expect(statement).toContainText(`(${sold ? 1 : 0})`);
  await statement.click();
  const drawer = statement.locator('xpath=..');
  const drawerText = await drawer.innerText();
  expect(digits(drawerText)).toContain(`${sold ? due : 0} ج.م`);
  if (sold) {
    expect(drawerText).toContain('Sale ACC-000008');
    expect(digits(drawerText)).toContain(`+${due}`);
  } else expect(drawerText).not.toContain('Sale ACC-');
  await screenshot(drawer, `${prefix}-drawer.png`);
  await page.goto('/mobiles');
  const stock = page.locator('tr').filter({ hasText: 'F24 synthetic phone' });
  await expect(stock).toHaveCount(1);
  await expect(stock.locator('td').nth(6)).toHaveText(String(sold ? 1 : 2));
  const stockText = await stock.innerText();
  await screenshot(stock, `${prefix}-stock.png`);
  await stock.getByTitle('عرض الدفعات').click();
  const batch = page.getByRole('heading', { name: 'سجل الدفعات النشطة' }).locator('xpath=../../..');
  await expect(batch).toContainText(`${sold ? 1 : 2} من أصل 2`);
  const batchText = await batch.innerText();
  await screenshot(batch, `${prefix}-batch.png`);
  return { sales, drawer: drawerText, stock: stockText, batch: batchText };
}

for (const scenario of [
  { id: 'due150-blocked-then-normal', due: 150, tender: '200', boundary: false },
  { id: 'due180-blocked-then-normal', due: 180, tender: '200', boundary: false },
  { id: 'due180-inclusive-boundary', due: 180, tender: '100180', boundary: true },
]) test(`F24 compiled Web: ${scenario.id}`, async ({ page, context, baseURL }) => {
  mkdirSync(output, { recursive: true });
  const evidence: Record<string, unknown> = { scenario, observedAt: new Date().toISOString(),
    buildLabel: process.env.F24_BUILD_LABEL ?? 'current', sourceCommit: process.env.F24_SOURCE_COMMIT ?? 'not supplied',
    status: 'incomplete-or-failed',
    method: 'fixture once; ordinary login and POS; passive print observation; sanitized read-only business snapshots; new-tab public readback' };
  const served = new Map<string, { sha256?: string; matchesBuiltDisk?: boolean; captureError?: string }>();
  const pending: Promise<void>[] = [];
  const externalHosts = new Set<string>();
  let popups = 0;
  context.on('page', () => { popups += 1; });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    externalHosts.add(url.hostname);
    return route.abort();
  });
  context.on('response', response => {
    const pathname = new URL(response.url()).pathname;
    if (response.status() !== 200 || !pathname.startsWith('/assets/') || !pathname.endsWith('.js')) return;
    pending.push((async () => {
      const body = await response.body();
      served.set(pathname, { sha256: sha256(body), matchesBuiltDisk: body.equals(readFileSync(path.join(root, 'dist', pathname))) });
    })().catch(error => { served.set(pathname, { captureError: String(error).split('\n')[0] }); }));
  });
  try {
    await fixture(page, scenario.due);
    await loginAsOwner(page);
    await payment(page, scenario.due);
    const before = await storage(page);
    evidence.before = summary(before);
    const blocked: Array<Record<string, unknown>> = [];
    if (!scenario.boundary) {
      for (const tender of ['999999999', '999999999999', String(scenario.due + 100000.01), '0', '-1', String(scenario.due - 0.01)]) {
        await typeTender(page, tender);
        const confirm = page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' });
        await expect(confirm).toBeDisabled();
        const panel = page.getByRole('heading', { name: 'إتمام الدفع' }).locator('xpath=../..');
        const warning = (await panel.getByRole('alert').count()) ? await panel.getByRole('alert').innerText() : null;
        if (Number(tender) > scenario.due + 100000) {
          expect(warning).toContain('الفكة أكبر');
          await expect(panel.getByText('الفكة / الباقي', { exact: true })).toHaveCount(0);
        }
        await screenshot(panel, `${scenario.id}-blocked-${tender}.png`);
        // Physical pointer click on disabled control; no force/dispatch/handler call.
        const bounds = await confirm.boundingBox();
        expect(bounds).not.toBeNull();
        await page.mouse.click(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
        await expect(page.getByRole('heading', { name: 'إتمام الدفع' })).toBeVisible();
        expect(await storage(page)).toEqual(before);
        await page.getByLabel('المبلغ المدفوع من العميل').press('Enter');
        await page.waitForTimeout(120);
        await expect(page.getByRole('heading', { name: 'إتمام الدفع' })).toBeVisible();
        expect(await storage(page)).toEqual(before);
        expect(await printObservation(page)).toEqual({ frames: 0, beforePrint: 0 });
        expect(popups).toBe(0);
        blocked.push({ tender, exactInput: await page.getByLabel('المبلغ المدفوع من العميل').inputValue(),
          warning, confirmDisabled: true, buttonAndEnterUnchanged: true,
          paymentText: await panel.innerText(), business: summary(await storage(page)), print: await printObservation(page) });
      }
      evidence.blocked = blocked;
      await page.close();
      page = await context.newPage();
      await observePrint(page);
      await loginAsOwner(page); // no fixture or session script on this new tab
      evidence.reopenedAfterBlocked = await publicReadback(page, `${scenario.id}-blocked-reopened`, scenario.due, false);
      await payment(page, scenario.due, false); // use the persisted, unchanged cart
    }
    if (scenario.boundary) {
      const previews: Array<Record<string, unknown>> = [];
      for (const tender of ['180.01', '100179.99']) {
        await typeTender(page, tender);
        await expect(page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' })).toBeEnabled();
        expect(await storage(page)).toEqual(before);
        const panel = page.getByRole('heading', { name: 'إتمام الدفع' }).locator('xpath=../..');
        previews.push({ tender, confirmEnabled: true, paymentText: await panel.innerText(), committed: false });
      }
      evidence.acceptedCentPreviews = previews;
    }
    await typeTender(page, scenario.tender);
    const confirm = page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' });
    await expect(confirm).toBeEnabled();
    const paymentPanel = page.getByRole('heading', { name: 'إتمام الدفع' }).locator('xpath=../..');
    evidence.acceptedPaymentText = await paymentPanel.innerText();
    await screenshot(paymentPanel, `${scenario.id}-accepted-payment.png`);
    await confirm.click();
    const success = page.getByRole('region', { name: 'تمت العملية بنجاح', exact: true });
    await expect(success).toBeVisible();
    await expect(success).toContainText('ACC-000008');
    const change = Number(scenario.tender) - scenario.due;
    expect(digits(await success.innerText())).toContain(`${change} ج.م`);
    evidence.successText = await success.innerText();
    await screenshot(success, `${scenario.id}-success.png`);
    await expect.poll(async () => summary(await storage(page)).ledger.length).toBe(1);
    const after = summary(await storage(page));
    expect(after.invoiceCounter).toBe('8');
    expect(after.sales).toEqual([{ invoiceNumber: 'ACC-000008', total: scenario.due, paymentMethod: 'cash' }]);
    expect(after.stock).toEqual([{ quantity: 1 }]);
    expect(after.batches).toEqual([{ remainingQty: 1 }]);
    expect(after.movements).toBe(1);
    expect(after.completedAudits).toBe(1);
    expect(after.ledger[0].amount).toBe(scenario.due);
    expect(after.cartLines).toBe(0); // current cart key may be removed, not literal []
    evidence.after = after;
    await expect.poll(async () => (await printObservation(page)).frames).toBe(1);
    await page.waitForTimeout(1000);
    expect(await printObservation(page)).toEqual({ frames: 1, beforePrint: 1 });
    evidence.acceptedPrint = await printObservation(page);
    await page.getByRole('button', { name: 'بدء بيع جديد', exact: true }).click();
    await expect(page.getByRole('list', { name: 'منتجات في السلة' })).toContainText('السلة فارغة');
    evidence.emptyCartText = await page.getByRole('list', { name: 'منتجات في السلة' }).innerText();
    await page.close();
    page = await context.newPage();
    await loginAsOwner(page);
    evidence.reopenedAfterSale = await publicReadback(page, `${scenario.id}-sale-reopened`, scenario.due, true);
    expect(summary(await storage(page))).toEqual(after);
    await Promise.all(pending);
    expect([...served.keys()].some(name => /\/POS-/.test(name))).toBe(true);
    expect([...served.values()].every(asset => asset.matchesBuiltDisk === true)).toBe(true);
    // Fonts declared by the app are intentionally blocked, like every external
    // request. No connection to a shop, API or payment provider is permitted.
    expect([...externalHosts].every(host => host === 'fonts.googleapis.com')).toBe(true);
    evidence.status = 'passed';
  } finally {
    await Promise.all(pending);
    evidence.servedJavaScript = Object.fromEntries(served);
    evidence.blockedExternalHosts = [...externalHosts];
    writeFileSync(path.join(output, `${scenario.id}.json`), JSON.stringify(evidence, null, 2) + '\n');
  }
});
