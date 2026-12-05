import { test, expect, type Page } from '@playwright/test';

// A same-origin, module-only harness: no login/license bypass and no real shop.
async function openHarness(page: Page) {
  await page.route('http://127.0.0.1:4945/', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="ar"><title>متجر اختبار 247</title><body>اختبار تخزين معزول</body></html>' }));
  await page.goto('/');
  await page.evaluate(async () => {
    const load = new Function('url', 'return import(url)');
    Object.assign(window, {
      tx247: await load('/src/services/saleTransaction.ts'),
      helper247: await load('/src/lib/localStorageHelper.ts'),
      sales247: await load('/src/repositories/saleRepository.ts'),
      batches247: await load('/src/data/batchesData.ts'),
    });
  });
}

test('A rollback preserves B invoice and purchase written by another real Chromium page; reopening blocks retry', async ({ page, context }) => {
  await openHarness(page);
  const b = await context.newPage();
  await openHarness(b);
  await page.evaluate(() => {
    localStorage.setItem('gx_sales_v2', JSON.stringify([{ id: 'old', invoiceNumber: 'TEST-old' }]));
    localStorage.setItem('gx_product_batches_v1', JSON.stringify([{ id: 'batch', remainingQty: 10 }]));
  });
  await page.evaluate(`(() => {
    window.pending247 = window.tx247.withSaleStorageTransaction([], async () => {
      window.helper247.setStorageItem('gx_sales_v2', [{ id: 'old', invoiceNumber: 'TEST-old' }, { id: 'A', invoiceNumber: 'TEST-A' }]);
      window.helper247.setStorageItem('gx_product_batches_v1', [{ id: 'batch', remainingQty: 9 }]);
      await new Promise(resolve => { window.release247 = resolve; });
      throw new Error('synthetic A failure');
    }).then(() => 'unexpected success', error => error.message);
  })()`);
  await b.evaluate(`(() => {
    window.sales247.saveSale({ id: 'B', invoiceNumber: 'TEST-B', date: '2026-12-02T08:00:00.000Z', items: [], total: 150, paymentMethod: 'cash', employee: 'test' });
    window.batches247.saveBatches([{ id: 'batch', productId: 'p', quantity: 10, remainingQty: 9, costPrice: 100, salePrice: 150, purchaseDate: '2026-12-01' }, { id: 'purchase-B', productId: 'p', quantity: 20, remainingQty: 20, costPrice: 100, salePrice: 150, purchaseDate: '2026-12-02' }]);
  })()`);
  await page.evaluate('window.release247()');
  const error = await page.evaluate<string>('window.pending247');
  expect(error).toContain('أوقف إعادة المحاولة');
  const state = await b.evaluate(() => ({ sales: JSON.parse(localStorage.getItem('gx_sales_v2')!), batches: JSON.parse(localStorage.getItem('gx_product_batches_v1')!), recovery: localStorage.getItem('gx_sale_recovery_v1') }));
  expect(state.sales.some((sale: { id: string }) => sale.id === 'B')).toBe(true);
  expect(state.batches.find((batch: { id: string }) => batch.id === 'purchase-B').remainingQty).toBe(20);
  expect(state.recovery).not.toBeNull();
  await page.close(); await b.close();
  const reopened = await context.newPage(); await openHarness(reopened);
  const retry = await reopened.evaluate(`(async () => {
    let calls = 0;
    try { await window.tx247.withSaleStorageTransaction([], () => { calls++; }); } catch (error) { return { calls, message: error.message }; }
    return { calls };
  })()`);
  expect(retry.calls).toBe(0);
  expect(retry.message).toContain('مراجعة');
  expect(await reopened.evaluate(() => JSON.parse(localStorage.getItem('gx_sales_v2')!).some((sale: { id: string }) => sale.id === 'B'))).toBe(true);
});

test('real Chromium quota aborts before an unjournalled business write and preserves old invoices', async ({ page }) => {
  await openHarness(page);
  const result = await page.evaluate(`(async () => {
    const before = JSON.stringify([{ id: 'old' }]);
    localStorage.setItem('gx_sales_v2', before);
    let message = '';
    try {
      await window.tx247.withSaleStorageTransaction([], () => window.helper247.setStorageItem('gx_sales_v2', [{ id: 'oversize', data: 'X'.repeat(6 * 1024 * 1024) }]));
    } catch (error) { message = error.message; }
    return { message, preserved: localStorage.getItem('gx_sales_v2') === before, recovery: localStorage.getItem('gx_sale_recovery_v1') };
  })()`);
  expect(result.message).toContain('مساحة التخزين ممتلئة');
  expect(result.preserved).toBe(true);
  expect(result.recovery).toBeNull();
});

test('persistent restoration failure never removes the current invoice list and survives page close', async ({ page, context }) => {
  await openHarness(page);
  const outcome = await page.evaluate(`(async () => {
    localStorage.setItem('gx_sales_v2', JSON.stringify([{ id: 'old' }]));
    const original = Storage.prototype.setItem;
    let message = '';
    try {
      await window.tx247.withSaleStorageTransaction([], () => {
        window.helper247.setStorageItem('gx_sales_v2', [{ id: 'old' }, { id: 'A' }]);
        Storage.prototype.setItem = function(key, value) {
          if (key === 'gx_sales_v2') throw new DOMException('synthetic persistent quota', 'QuotaExceededError');
          return original.call(this, key, value);
        };
        throw new Error('synthetic write failure');
      });
    } catch (error) { message = error.message; }
    finally { Storage.prototype.setItem = original; }
    return { message, sales: localStorage.getItem('gx_sales_v2'), recovery: localStorage.getItem('gx_sale_recovery_v1') };
  })()`);
  expect(outcome.sales).not.toBeNull();
  expect(outcome.recovery).not.toBeNull();
  await page.close();
  const reopened = await context.newPage(); await openHarness(reopened);
  const retry = await reopened.evaluate(`(async () => {
    let calls = 0;
    try { await window.tx247.withSaleStorageTransaction([], () => { calls++; }); } catch (error) { return { calls, message: error.message }; }
    return { calls };
  })()`);
  expect(retry.calls).toBe(0);
  expect(retry.message).toContain('مراجعة');
});
