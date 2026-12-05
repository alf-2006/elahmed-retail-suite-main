import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { loginAsOwner, seedApp } from './support/app';

// One-shot fresh-shop setup follows PR #250; this adds seven receipts and return identity,
// not another two-sale persistence test. All records belong to this isolated test context.
const PRODUCT_ID = 'f07-identity-product';
const PRODUCT_NAME = 'F07 Receipt Identity Product';
async function openShop(page: Page) {
  await seedApp(page);
  await loginAsOwner(page);
  await page.evaluate(({ id, name }) => {
    const state = {
      gx_mobiles_v2: [{ id, name, barcode: 'F07-ID-001', deviceType: 'mobile', category: 'F07', condition: 'new', quantity: 7,
        oldCostPrice: 60, newCostPrice: 60, salePrice: 100, profitMargin: 40, source: 'mobile', brand: 'F07', model: 'Identity',
        isArchived: false, deletedAt: null, createdAt: '2026-12-02T06:00:00.000Z', updatedAt: '2026-12-02T06:00:00.000Z' }],
      gx_products: [], gx_sales_v2: [], gx_returns_v2: [], gx_stock_movements_v2: [], gx_audit_logs_v2: [],
      gx_wallets: [{ id: 'wallet_cash', name: 'الصندوق', balance: 0, isDefault: true, createdAt: '2026-12-02T06:00:00.000Z' }],
      gx_wallet_transactions: [], gx_current_cart: [], gx_held_invoices: [],
      app_settings: { companyName: 'F07 Isolated Test', branchName: 'F07', blockSaleWithoutStock: true },
    };
    for (const [key, value] of Object.entries(state)) localStorage.setItem(key, JSON.stringify(value));
    localStorage.removeItem('gx_invoice_counter_sales');
    sessionStorage.clear();
  }, { id: PRODUCT_ID, name: PRODUCT_NAME });
  await loginAsOwner(page);
  await page.goto('/pos');
}
async function readState(page: Page) {
  return page.evaluate((id) => {
    const parse = (key: string) => JSON.parse(localStorage.getItem(key) || '[]');
    const transactions = parse('gx_wallet_transactions');
    return { sales: parse('gx_sales_v2'), returns: parse('gx_returns_v2'),
      stock: parse('gx_mobiles_v2').find((p: { id: string }) => p.id === id)?.quantity,
      counter: Number(localStorage.getItem('gx_invoice_counter_sales')),
      balance: transactions.filter((tx: { walletId: string }) => tx.walletId === 'wallet_cash').reduce((sum: number, tx: { type: string; amount: number }) => sum + (['withdrawal', 'transfer_out'].includes(tx.type) ? -tx.amount : tx.amount), 0),
    };
  }, PRODUCT_ID);
}
async function sell(page: Page, count: number) {
  await page.getByText(PRODUCT_NAME, { exact: true }).first().click();
  await page.getByRole('button', { name: /إتمام البيع/ }).click();
  await page.getByLabel('المبلغ المدفوع من العميل').fill('100');
  await page.getByRole('button', { name: /تأكيد الدفع/ }).click();
  await expect.poll(async () => (await readState(page)).sales.length).toBe(count);
  // The success state is intentionally persistent; start the next sale explicitly.
  await page.getByRole('button', { name: 'بدء بيع جديد', exact: true }).click();
  await expect(page.locator('button[aria-label^="إتمام البيع"]')).toBeVisible();
}
async function fullReturn(page: Page) {
  await page.getByRole('button', { name: 'إرجاع كامل للفاتورة', exact: true }).click();
  await page.getByRole('button', { name: 'تأكيد الإرجاع الكامل', exact: true }).click();
}

test.beforeEach(async ({ page }) => openShop(page));
test('seven POS receipts survive reload and return only receipt four', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  for (let count = 1; count <= 7; count++) await sell(page, count);
  const before = await readState(page);
  expect(before.sales.map((s: { invoiceNumber: string }) => s.invoiceNumber).sort()).toEqual(Array.from({ length: 7 }, (_, i) => `ACC-${String(i + 1).padStart(6, '0')}`));
  expect(new Set(before.sales.map((s: { id: string }) => s.id)).size).toBe(7);
  expect(before.stock).toBe(0);
  expect(before.balance).toBe(700);
  expect(before.counter).toBe(7);
  await page.reload();
  expect(await readState(page)).toEqual(before);
  const target = before.sales.find((s: { invoiceNumber: string }) => s.invoiceNumber === 'ACC-000004');
  await page.goto('/sales');
  const row = page.getByRole('row').filter({ hasText: 'ACC-000004' });
  await row.getByTitle('فتح في صفحة المرتجعات').click();
  await expect(page).toHaveURL(new RegExp(`saleId=${target.id}`));
  await fullReturn(page);
  await expect.poll(async () => (await readState(page)).returns.length).toBe(1);
  const after = await readState(page);
  expect(after.returns[0].originalSaleId).toBe(target.id);
  expect(after.returns[0].originalInvoiceNumber).toBe('ACC-000004');
  expect(after.sales).toHaveLength(7);
  expect(after.sales.filter((s: { status: string }) => s.status === 'returned').map((s: { id: string }) => s.id)).toEqual([target.id]);
  expect(after.stock).toBe(1);
  expect(after.balance).toBe(600);
  await page.reload();
  expect(await readState(page)).toEqual(after);
  const statePath = testInfo.outputPath('before-after-state.json');
  await writeFile(statePath, JSON.stringify({ before, after }, null, 2));
  await testInfo.attach('before-after-state', { path: statePath, contentType: 'application/json' });
});

test('seven legacy duplicate receipts totaling 15700 reject ambiguity and return receipt six, not seven', async ({ page }, testInfo) => {
  // This models the reported damaged snapshot, not the unproven mechanism that created it.
  await page.evaluate((id) => {
    const sales = Array.from({ length: 7 }, (_, index) => {
      const price = index === 6 ? 13600 : (index + 1) * 100;
      return { id: `f07-legacy-${index + 1}`, invoiceNumber: 'ACC-000001',
        date: `2026-12-02T10:00:0${index}.000Z`,
        items: [{ productId: id, name: 'F07 Receipt Identity Product', qty: 1, price, cost: 60, lineDiscount: 0 }],
        subtotal: price, total: price, discount: 0, totalCost: 60, grossProfit: price - 60,
        marginPct: 40, paymentMethod: 'cash', cashAmount: price, employee: 'F07', status: 'active' };
    });
    localStorage.setItem('gx_sales_v2', JSON.stringify(sales));
    localStorage.setItem('gx_invoice_counter_sales', '1');
    const products = JSON.parse(localStorage.getItem('gx_mobiles_v2') || '[]');
    products[0].quantity = 0;
    localStorage.setItem('gx_mobiles_v2', JSON.stringify(products));
    localStorage.setItem('gx_wallet_transactions', JSON.stringify([{ id: 'f07-fixture-deposit', walletId: 'wallet_cash', type: 'deposit', amount: 15700, date: '2026-12-02' }]));
  }, PRODUCT_ID);
  const before = await readState(page);
  expect(before.sales.reduce((sum: number, s: { total: number }) => sum + s.total, 0)).toBe(15700);
  await page.goto('/returns?invoice=ACC-000001');
  await expect(page.getByText('رقم الفاتورة مكرر؛ افتح الفاتورة المحددة من سجل المبيعات أو ابحث بمعرّف البيع.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'إرجاع كامل للفاتورة', exact: true })).toHaveCount(0);
  expect(await readState(page)).toEqual(before);
  // Select the sixth row through the real Sales UI, not a guessed invoice lookup.
  await page.goto('/sales');
  const row = page.getByRole('row').filter({ hasText: 'ACC-000001' }).filter({ has: page.getByText(/^600\.00\s+ج\.م$/) });
  await row.getByTitle('فتح في صفحة المرتجعات').click();
  await expect(page).toHaveURL(/saleId=f07-legacy-6/);
  await fullReturn(page);
  await expect.poll(async () => (await readState(page)).returns.length).toBe(1);
  const after = await readState(page);
  expect(after.returns[0].originalSaleId).toBe('f07-legacy-6');
  expect(after.returns[0].originalInvoiceNumber).toBe('ACC-000001');
  expect(after.returns[0].totalRefund).toBe(600);
  expect(after.sales).toHaveLength(7);
  expect(after.sales.filter((s: { status: string }) => s.status === 'returned').map((s: { id: string }) => s.id)).toEqual(['f07-legacy-6']);
  expect(after.sales.find((s: { id: string }) => s.id === 'f07-legacy-7').status).toBe('active');
  expect(after.sales.map((s: { invoiceNumber: string }) => s.invoiceNumber)).toEqual(Array(7).fill('ACC-000001'));
  expect(after.sales.reduce((sum: number, s: { total: number }) => sum + s.total, 0)).toBe(15700);
  expect(after.counter).toBe(1);
  expect(after.stock).toBe(1);
  expect(after.balance).toBe(15100);
  await page.reload();
  expect(await readState(page)).toEqual(after);
  const statePath = testInfo.outputPath('legacy-return-state.json');
  await writeFile(statePath, JSON.stringify({ before, after }, null, 2));
  await testInfo.attach('legacy-return-state', { path: statePath, contentType: 'application/json' });
});
