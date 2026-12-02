import { expect, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { seedSampleBackup, loginAsOwner } from '../../../../e2e/support/app';

export const PRODUCT_NAME = 'Samsung Galaxy S24 Ultra';
export const PRODUCT_ID = 'mob-001';
export const UNIT_PRICE = 43_990;
export const DRAWER_ID = 'wallet-cash-main';

export async function seedF30(page: Page, quantity: number): Promise<void> {
  const backup = JSON.parse(readFileSync('sample_backup.json', 'utf8'));
  const sales = [...backup.sales];
  // sample_backup.json has three receipts. Retain them, then add eighteen
  // explicitly synthetic historical receipts to reach the requested baseline.
  for (let number = sales.length + 1; number <= 21; number += 1) {
    sales.push({
      ...backup.sales[2],
      id: `f30-historical-${number}`,
      invoiceNumber: `INV-${String(number).padStart(4, '0')}`,
      date: '2026-12-01T09:00:00.000Z',
      employee: 'F30 synthetic historical cashier',
    });
  }
  const initialState = {
    gx_sales_v2: sales,
    gx_mobiles_v2: backup.mobiles.map((item: { id: string }) => item.id === PRODUCT_ID
      ? { ...item, quantity, salePrice: UNIT_PRICE } : item),
    gx_wallets: [{ ...backup.wallets[0], balance: 0, isDefault: true }],
    gx_wallet_transactions: [],
    gx_stock_movements_v2: [],
    gx_audit_logs_v2: [],
    gx_product_batches_v1: [],
    gx_blacklist: [],
    app_settings: {
      ...Object.fromEntries(backup.settings.map((entry: { key: string; value: unknown }) => [entry.key, entry.value])),
      blockSaleWithoutStock: true,
      theme: 'light',
      language: 'ar',
    },
    'elahmed-theme': 'light',
  };
  await seedSampleBackup(page);
  // Runs before the first React mount only. Reloads and later tabs are never
  // reseeded. There are no application-state writes after this initial seed.
  await page.addInitScript(({ state }) => {
    if (localStorage.getItem('__f30_initial_seed__') === 'yes') return;
    for (const [key, value] of Object.entries(state)) {
      localStorage.setItem(key, JSON.stringify(value));
    }
    localStorage.setItem('__f30_initial_seed__', 'yes');
  }, { state: initialState });
}

export async function openIndependentCashiers(page: Page): Promise<[Page, Page]> {
  await loginAsOwner(page);
  await page.goto('/pos');
  await expect(page.getByText('السلة فارغة', { exact: true })).toBeVisible();
  // Open both pages while persisted cart is still empty. Each React provider
  // legitimately starts with an independent empty in-memory cashier cart.
  const second = await page.context().newPage();
  await loginAsOwner(second);
  await second.goto('/pos');
  await expect(second.getByText('السلة فارغة', { exact: true })).toBeVisible();
  return [page, second];
}

export async function addAndPrepareCashPayment(page: Page): Promise<void> {
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await search.fill(PRODUCT_NAME);
  await search.press('Enter');
  await expect(page.getByRole('listitem', { name: `${PRODUCT_NAME} - الكمية: 1 - السعر: ${UNIT_PRICE} ج.م`, exact: true })).toBeVisible();
  await page.getByRole('button', { name: /إتمام البيع/ }).click();
  await expect(page.getByRole('button', { name: 'طريقة الدفع: نقدي', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('المبلغ المدفوع من العميل').fill(String(UNIT_PRICE));
  await expect(page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع', exact: true })).toBeEnabled();
}

type Receipt = { id: string; invoiceNumber: string; total: number; paymentMethod: string; items: { qty: number }[] };
type LedgerEntry = { type: string; subType: string; walletId: string; reference: string; amount: number };

export async function readState(page: Page) {
  return page.evaluate(() => ({
    sales: JSON.parse(localStorage.getItem('gx_sales_v2') || '[]') as Receipt[],
    transactions: JSON.parse(localStorage.getItem('gx_wallet_transactions') || '[]') as LedgerEntry[],
    mobiles: JSON.parse(localStorage.getItem('gx_mobiles_v2') || '[]') as { id: string; quantity: number }[],
    wallets: JSON.parse(localStorage.getItem('gx_wallets') || '[]'),
    stockMovements: JSON.parse(localStorage.getItem('gx_stock_movements_v2') || '[]'),
    cart: JSON.parse(localStorage.getItem('gx_current_cart') || '[]') as { qty: number }[],
    electronBridgePresent: !!(window as Window & { electron?: unknown }).electron,
    secureContext: window.isSecureContext,
    webLocksAvailable: !!navigator.locks,
  }));
}

export async function uiOutcome(page: Page) {
  const success = page.getByRole('region', { name: 'تمت العملية بنجاح', exact: true });
  const successVisible = await success.isVisible();
  return {
    url: page.url(),
    successVisible,
    successText: successVisible ? await success.innerText() : null,
    bodyText: await page.locator('body').innerText(),
  };
}

export function summarize(initial: Awaited<ReturnType<typeof readState>>, current: Awaited<ReturnType<typeof readState>>) {
  const ids = new Set(initial.sales.map((sale) => sale.id));
  const newSales = current.sales.filter((sale) => !ids.has(sale.id));
  const newIds = new Set(newSales.map((sale) => sale.id));
  const deposits = current.transactions.filter((entry) => entry.type === 'deposit' && entry.subType === 'sale_cash' && newIds.has(entry.reference));
  const balanceCents = current.transactions.filter((entry) => entry.walletId === DRAWER_ID).reduce((sum: number, entry) =>
    sum + (entry.type === 'deposit' || entry.type === 'transfer_in' ? 1 : -1) * Math.round(entry.amount * 100), 0);
  return {
    initialReceiptCount: initial.sales.length,
    receiptCount: current.sales.length,
    newReceiptCount: newSales.length,
    newSales,
    invoiceNumbers: newSales.map((sale) => sale.invoiceNumber),
    distinctInvoiceCount: new Set(newSales.map((sale) => sale.invoiceNumber)).size,
    stockBefore: initial.mobiles.find((item) => item.id === PRODUCT_ID)?.quantity,
    stockAfter: current.mobiles.find((item) => item.id === PRODUCT_ID)?.quantity,
    cashEntries: deposits,
    cashEntryCount: deposits.length,
    actualSaleTotal: newSales.reduce((sum: number, sale) => sum + sale.total, 0),
    actualLedgerDepositTotal: deposits.reduce((sum: number, entry) => sum + entry.amount, 0),
    drawerBalanceFromActualLedger: balanceCents / 100,
    persistedCartQty: current.cart.reduce((sum: number, item) => sum + item.qty, 0),
  };
}

export async function captureReadOnlyNetwork(context: BrowserContext, messages: unknown[]) {
  context.on('page', page => {
    page.on('pageerror', error => messages.push({ type: 'pageerror', text: error.message }));
    page.on('console', message => {
      if (message.type() === 'error' || message.type() === 'warning') messages.push({ type: message.type(), text: message.text() });
    });
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['127.0.0.1', 'localhost'].includes(url.hostname) || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    messages.push({ type: 'blocked-nonlocal-request', url: route.request().url() });
    return route.abort('blockedbyclient');
  });
}
