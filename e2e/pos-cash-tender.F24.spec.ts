import { expect, test, type Page } from '@playwright/test';
import { loginAsOwner, seedApp } from './support/app';

const keys = ['gx_sales_v2', 'gx_stock_movements_v2', 'gx_audit_logs_v2', 'gx_wallets',
  'gx_wallet_transactions', 'gx_mobiles_v2', 'gx_product_batches_v1', 'gx_invoice_counter_sales', 'gx_current_cart'];
const storage = (page: Page) => page.evaluate(list => Object.fromEntries(list.map(key => [key, localStorage.getItem(key)])), keys);

test.beforeEach(async ({ page, context }) => {
  // Synthetic local records only; no sample backup and no real shop data.
  await seedApp(page);
  await page.addInitScript(() => {
    if (localStorage.getItem('__f24_seed__')) return;
    const now = '2026-01-01T00:00:00.000Z';
    localStorage.setItem('gx_mobiles_v2', JSON.stringify([{
      id: 'f24-browser-phone', name: 'F24 synthetic phone', model: 'fixture',
      barcode: 'F240001', category: 'mobiles', source: 'mobile', condition: 'new',
      quantity: 2, salePrice: 180, costPrice: 100, newCostPrice: 100,
      supplier: 'fixture', createdAt: now, updatedAt: now, deletedAt: null,
    }]));
    localStorage.setItem('gx_product_batches_v1', JSON.stringify([{
      id: 'f24-browser-batch', productId: 'f24-browser-phone', inventoryType: 'mobiles',
      productName: 'F24 synthetic phone', costPrice: 100, salePrice: 180,
      quantity: 2, remainingQty: 2, purchaseDate: now, supplier: 'fixture',
      notes: '', createdAt: now, updatedAt: now,
    }]));
    localStorage.setItem('gx_wallets', JSON.stringify([{
      id: 'f24-browser-cash', name: 'F24 local cash', type: 'cash', balance: 0,
      isDefault: true, createdAt: now, updatedAt: now,
    }]));
    for (const key of ['gx_sales_v2', 'gx_stock_movements_v2', 'gx_audit_logs_v2',
      'gx_wallet_transactions', 'gx_computers_v2', 'gx_devices_v2', 'gx_warehouse_items']) {
      localStorage.setItem(key, '[]');
    }
    localStorage.setItem('gx_invoice_counter_sales', '7');
    localStorage.setItem('gx_migration_batches_done', 'true');
    localStorage.setItem('__f24_seed__', 'true');
  });
  // Observe real receipt generation while replacing the native print dialog only.
  await context.addInitScript(() => {
    const state = window as unknown as { __f24PrintCalls: number };
    state.__f24PrintCalls = 0;
    const append = Node.prototype.appendChild;
    Node.prototype.appendChild = function<T extends Node>(child: T): T {
      const result = append.call(this, child) as T;
      if (child instanceof HTMLIFrameElement && child.contentWindow) {
        child.contentWindow.print = () => {
          state.__f24PrintCalls += 1;
          child.contentWindow?.dispatchEvent(new Event('afterprint'));
        };
      }
      return result;
    };
    window.print = () => { state.__f24PrintCalls += 1; };
  });
  await loginAsOwner(page);
  await page.goto('/pos');
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await search.fill('F240001');
  await search.press('Enter');
  await page.getByRole('button', { name: /إتمام البيع —/ }).click();
  await expect(page.getByLabel('المبلغ المدفوع من العميل')).toHaveValue('180');
});

test('F24: rejects exact reported tender and over-boundary, then saves ordinary cash once', async ({ page }, testInfo) => {
  const before = await storage(page);
  const input = page.getByLabel('المبلغ المدفوع من العميل');
  const confirm = page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' });
  for (const tendered of ['999999999', '100180.01', '0', '-1', '179.99']) {
    await input.fill(tendered);
    await expect(confirm).toBeDisabled();
    if (Number(tendered) > 100180) await expect(page.getByRole('alert')).toContainText('الفكة أكبر');
    // A disabled click cannot dispatch; Enter exercises the keyboard callback.
    await input.press('Enter');
    await expect(page.getByRole('heading', { name: 'إتمام الدفع' })).toBeVisible();
    expect(await storage(page)).toEqual(before);
    await expect(page.locator('#gx-print-frame')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __f24PrintCalls: number }).__f24PrintCalls)).toBe(0);
    await testInfo.attach(`blocked-${tendered}.json`, { body: JSON.stringify(await storage(page), null, 2), contentType: 'application/json' });
  }
  await input.fill('200');
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByText('تمت العملية!')).toBeVisible();
  await expect(page.getByText(/٢٠ ج\.م/)).toBeVisible();
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('gx_wallet_transactions') || '[]').length)).toBe(1);
  const after = await storage(page);
  const sales = JSON.parse(after.gx_sales_v2!);
  expect(sales).toHaveLength(1);
  expect(sales[0].total).toBe(180);
  expect(sales[0]).not.toHaveProperty('change');
  expect(JSON.parse(after.gx_mobiles_v2!)[0].quantity).toBe(1);
  expect(JSON.parse(after.gx_product_batches_v1!)[0].remainingQty).toBe(1);
  expect(JSON.parse(after.gx_stock_movements_v2!)).toHaveLength(1);
  expect(JSON.parse(after.gx_audit_logs_v2!).filter((entry: { action: string }) => entry.action === 'sale_completed')).toHaveLength(1);
  expect(JSON.parse(after.gx_wallet_transactions!)[0].amount).toBe(180);
  // Wallet metadata intentionally stores zero; balances derive from the ledger.
  const cashBalance = await page.evaluate(async () => {
    const moduleUrl = '/src/data/walletsData.ts';
    const { getWallets } = await import(/* @vite-ignore */ moduleUrl);
    const wallets = await getWallets();
    return wallets.find((wallet: { id: string }) => wallet.id === 'f24-browser-cash')?.balance;
  });
  expect(cashBalance).toBe(180);
  expect(after.gx_invoice_counter_sales).toBe('8');
  expect(JSON.parse(after.gx_current_cart!)).toEqual([]);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __f24PrintCalls: number }).__f24PrintCalls)).toBe(1);
  await testInfo.attach('before.json', { body: JSON.stringify(before, null, 2), contentType: 'application/json' });
  await testInfo.attach('after.json', { body: JSON.stringify(after, null, 2), contentType: 'application/json' });
});

test('F24: accepts the inclusive 100000 change boundary', async ({ page }) => {
  await page.getByLabel('المبلغ المدفوع من العميل').fill('100180');
  const confirm = page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' });
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByText('تمت العملية!')).toBeVisible();
  await expect(page.getByText(/١٠٠٬٠٠٠ ج\.م/)).toBeVisible();
  const sales = await page.evaluate(() => JSON.parse(localStorage.getItem('gx_sales_v2') || '[]'));
  expect(sales).toHaveLength(1);
  expect(sales[0].total).toBe(180);
});
