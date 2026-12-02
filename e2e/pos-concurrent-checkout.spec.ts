import { expect, test, type Page } from '@playwright/test';
import { loginAsOwner, seedSampleBackup } from './support/app';

async function cartQuantity(page: Page): Promise<number> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('gx_current_cart');
    const cart = raw ? JSON.parse(raw) : [];
    return Array.isArray(cart)
      ? cart.reduce((sum, item) => sum + (Number(item?.qty) || 0), 0)
      : 0;
  });
}

async function addOneStockedItem(page: Page): Promise<void> {
  await page.goto('/pos');
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await search.fill('Samsung Galaxy S24 Ultra');
  await search.press('Enter');
  await expect(page.getByText('✅ تمت الإضافة').first()).toBeVisible();
  await expect.poll(() => cartQuantity(page)).toBe(1);
}

test('serializes distinct cashier intents: two independent carts produce two receipts and two cash debits', async ({ page }) => {
  await seedSampleBackup(page);
  await loginAsOwner(page);
  await addOneStockedItem(page);

  // A second page in this browser context shares the origin and Web Lock, but
  // the first page keeps its own in-memory cart. Clear persisted cart before
  // opening page two so each cashier starts with one independent intent.
  const secondPage = await page.context().newPage();
  await loginAsOwner(secondPage);
  await secondPage.evaluate(() => localStorage.setItem('gx_current_cart', '[]'));
  await addOneStockedItem(secondPage);

  // Printing is deliberately outside the checkout lock; suppress it here so
  // the acceptance test observes persistence rather than a system print UI.
  await page.evaluate(() => { window.print = () => undefined; });
  await secondPage.evaluate(() => { window.print = () => undefined; });

  const beforeSales = await page.evaluate(() =>
    (JSON.parse(localStorage.getItem('gx_sales_v2') || '[]') as {id: string}[]).map(s => s.id),
  );
  await Promise.all([
    page.getByRole('button', { name: /إتمام البيع/ }).click(),
    secondPage.getByRole('button', { name: /إتمام البيع/ }).click(),
  ]);
  await expect(page.getByRole('button', { name: /تأكيد الدفع/ })).toBeVisible();
  await expect(secondPage.getByRole('button', { name: /تأكيد الدفع/ })).toBeVisible();

  for (const tab of [page, secondPage]) {
    await tab.evaluate(() => {
      const observer = new MutationObserver(() => {
        if (document.body.innerText.includes('تمت العملية!')) {
          document.documentElement.dataset.qaConfirmedSale = 'yes';
          observer.disconnect();
        }
      });
      observer.observe(document.body, { subtree: true, childList: true });
    });
  }
  // These are two distinct confirmations from two tabs, not a duplicate click
  // in one tab. Web Locks serializes their full live-read/write critical
  // sections, including wallet posting, while allowing both intents to finish.
  await Promise.all([
    page.getByRole('button', { name: /تأكيد الدفع/ }).click(),
    secondPage.getByRole('button', { name: /تأكيد الدفع/ }).click(),
  ]);
  await expect(page.locator('html')).toHaveAttribute('data-qa-confirmed-sale', 'yes');
  await expect(secondPage.locator('html')).toHaveAttribute('data-qa-confirmed-sale', 'yes');

  const state = await page.evaluate(() => ({
    sales: JSON.parse(localStorage.getItem('gx_sales_v2') || '[]'),
    transactions: JSON.parse(localStorage.getItem('gx_wallet_transactions') || '[]'),
    mobiles: JSON.parse(localStorage.getItem('gx_mobiles_v2') || '[]'),
  }));
  const newSales = state.sales.filter((sale: { id: string }) => !beforeSales.includes(sale.id));
  expect(newSales).toHaveLength(2);
  expect(new Set(newSales.map((sale: { invoiceNumber: string }) => sale.invoiceNumber)).size).toBe(2);

  const saleIds = new Set(newSales.map((sale: { id: string }) => sale.id));
  const cashEntries = state.transactions.filter(
    (transaction: { reference?: string; subType?: string; type?: string }) =>
      transaction.type === 'deposit' && transaction.subType === 'sale_cash' && saleIds.has(transaction.reference || ''),
  );
  expect(cashEntries).toHaveLength(2);
  expect(cashEntries.map((entry: { amount: number }) => entry.amount)).toEqual(
    newSales.map((sale: { total: number }) => sale.total).sort((a, b) => a - b),
  );

  const stockedItem = state.mobiles.find((item: { id: string }) => item.id === 'mob-001');
  expect(stockedItem?.quantity).toBe(3);

  await secondPage.close();
});
