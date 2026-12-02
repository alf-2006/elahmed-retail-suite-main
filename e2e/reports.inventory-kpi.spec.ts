import { expect, test, type Page } from '@playwright/test';
import { loginAsOwner, seedApp } from './support/app';

const money = (value: number) => `${value.toLocaleString('ar-EG', { maximumFractionDigits: 0 })} ج.م`;
const valueNode = (page: Page, label: string) => page.getByText(label, { exact: true })
  .locator('xpath=..').locator('p.tabular-nums');
const keys = ['gx_products', 'gx_product_batches_v1', 'gx_damaged_items_v1', 'gx_sales_v2'];
async function snapshot(page: Page) {
  return page.evaluate((names) => Object.fromEntries(names.map(key => [key, localStorage.getItem(key)])), keys);
}
async function localOnly(page: Page) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
}

test('clean browser store does not invent stock or damaged records on startup/reload', async ({ page }) => {
  await localOnly(page);
  await page.goto('/login');
  const first = await snapshot(page);
  for (const key of keys) expect(JSON.parse(first[key] ?? '[]')).toEqual([]);
  await page.reload();
  expect(await snapshot(page)).toEqual(first);
});

test('real repository stock, zero batch and zero damaged loss; real 50,000 is retained across periods/reload', async ({ page }, testInfo) => {
  await localOnly(page);
  await seedApp(page);
  await page.goto('/login');
  // These are synthetic shop records, not demo records or production customer data.
  await page.evaluate(() => {
    const now = new Date().toISOString();
    localStorage.setItem('gx_products', JSON.stringify([
      { id: 'stock-paid', name: 'مخزون اختبار مدفوع', quantity: 2, newCostPrice: 250, salePrice: 400, category: 'اختبار' },
      { id: 'stock-zero', name: 'دفعة اختبار صفرية', quantity: 5, newCostPrice: 888, salePrice: 1000, category: 'اختبار' },
    ]));
    localStorage.setItem('gx_product_batches_v1', JSON.stringify([
      { id: 'batch-zero', productId: 'stock-zero', inventoryType: 'mobile', costPrice: 0, quantity: 5, remainingQty: 5, purchaseDate: now, createdAt: now },
    ]));
    localStorage.setItem('gx_damaged_items_v1', JSON.stringify([]));
    localStorage.setItem('gx_sales_v2', JSON.stringify([]));
  });
  await loginAsOwner(page);
  await page.goto('/reports');
  const before = await snapshot(page);
  await testInfo.attach('before-zero.json', { body: JSON.stringify(before, null, 2), contentType: 'application/json' });
  await expect(valueNode(page, 'خسائر الهالك')).toHaveText(money(0));
  await expect(valueNode(page, 'قيمة المخزون')).toHaveText(money(500));
  await page.reload();
  await expect(valueNode(page, 'قيمة المخزون')).toHaveText(money(500));
  expect(await snapshot(page)).toEqual(before);

  // Add a persisted synthetic document; the report uses its real repository reader.
  // No direct deletion/cleanup or guessed provenance.
  await page.evaluate(() => {
    const older = new Date();
    older.setMonth(older.getMonth() - 2);
    const records = JSON.parse(localStorage.getItem('gx_damaged_items_v1') ?? '[]');
    localStorage.setItem('gx_damaged_items_v1', JSON.stringify([...records, {
      id: 'documented-writeoff-50000', createdAt: new Date().toISOString(),
      date: older.toISOString(), productName: 'تالف اختبار موثق',
      quantity: 1, costPrice: 50_000, totalLoss: 50_000,
      reason: 'مستند اختبار مستقل', category: 'other', addedBy: 'مالك الاختبار',
    }]));
    window.dispatchEvent(new CustomEvent('local-storage', { detail: { key: 'gx_damaged_items_v1' } }));
  });
  const saved = await snapshot(page);
  await expect(valueNode(page, 'خسائر الهالك')).toHaveText(money(0));
  await page.getByRole('button', { name: 'هذا العام', exact: true }).click();
  await expect(valueNode(page, 'خسائر الهالك')).toHaveText(money(50_000));
  await page.getByRole('button', { name: 'اليوم', exact: true }).click();
  await expect(valueNode(page, 'خسائر الهالك')).toHaveText(money(0));
  await page.reload();
  await page.getByRole('button', { name: 'هذا العام', exact: true }).click();
  await expect(valueNode(page, 'خسائر الهالك')).toHaveText(money(50_000));
  expect(await snapshot(page)).toEqual(saved);
  await testInfo.attach('after-retained-50000.json', { body: JSON.stringify(saved, null, 2), contentType: 'application/json' });
});
