import { expect, test, type Page } from '@playwright/test';
import { loginAsOwner, seedApp } from './support/app';

const PRODUCT_ID = 'f07-sequential-product';
const PRODUCT_NAME = 'F07 Sequential Product';
const UNIT_PRICE = 100;
const INITIAL_STOCK = 3;

const freshShopState = {
  gx_mobiles_v2: [
    {
      id: PRODUCT_ID,
      name: PRODUCT_NAME,
      barcode: 'F07-0001',
      deviceType: 'mobile',
      category: 'اختبار F07',
      condition: 'new',
      quantity: INITIAL_STOCK,
      oldCostPrice: 60,
      newCostPrice: 60,
      salePrice: UNIT_PRICE,
      profitMargin: 40,
      supplier: '',
      source: 'mobile',
      storage: '',
      ram: '',
      color: '',
      brand: 'F07',
      model: 'Sequential',
      serialNumber: '',
      isArchived: false,
      deletedAt: null,
      createdAt: '2026-12-02T06:00:00.000Z',
      updatedAt: '2026-12-02T06:00:00.000Z',
    },
  ],
  gx_products: [],
  gx_sales_v2: [],
  gx_stock_movements_v2: [],
  gx_audit_logs_v2: [],
  gx_wallets: [
    {
      id: 'wallet_cash',
      name: 'الصندوق',
      balance: 0,
      icon: '💵',
      color: 'bg-emerald-100 text-emerald-700',
      isDefault: true,
      createdAt: '2026-12-02T06:00:00.000Z',
    },
  ],
  gx_wallet_transactions: [],
  gx_current_cart: [],
  gx_held_invoices: [],
  gx_invoice_counter_sales: undefined,
  app_settings: {
    companyName: 'F07 Fresh Shop',
    branchName: 'F07',
    blockSaleWithoutStock: true,
  },
};

async function seedFreshShop(page: Page) {
  await page.addInitScript(({ state }) => {
    for (const [key, value] of Object.entries(state)) {
      if (value === undefined) continue;
      localStorage.setItem(key, JSON.stringify(value));
    }
    localStorage.setItem('__playwright_f07_seed_applied__', 'true');
  }, { state: freshShopState });
}

async function openFreshShop(page: Page) {
  await seedApp(page);
  await seedFreshShop(page);
  await loginAsOwner(page);
  await page.goto('/pos');
  await expect(page.getByRole('button', { name: new RegExp(PRODUCT_NAME) })).toBeVisible();
}

async function completeCashSale(page: Page): Promise<string> {
  await page.getByRole('button', { name: new RegExp(PRODUCT_NAME) }).click();
  await expect(page.locator('[aria-label="سلة المشتريات"]')).toContainText(PRODUCT_NAME);
  await page.getByRole('button', { name: /إتمام البيع/ }).click();
  await page.getByRole('button', { name: /تأكيد الدفع/ }).click();

  const success = page.getByRole('button', { name: /تمت العملية بنجاح/ });
  await expect(success).toBeVisible();
  const invoiceNumber = (await success.locator('p').nth(1).textContent())?.trim();
  expect(invoiceNumber).toMatch(/^ACC-\d{6}$/);
  await success.click();
  await expect(page.getByRole('button', { name: /إتمام البيع/ })).toBeVisible();
  return invoiceNumber as string;
}

async function readSaleState(page: Page) {
  return page.evaluate(({ productId }) => {
    const parse = (key: string) => {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    };
    const sales = parse('gx_sales_v2') ?? [];
    const products = parse('gx_mobiles_v2') ?? [];
    const transactions = parse('gx_wallet_transactions') ?? [];
    const cashTransactions = transactions.filter((tx: { walletId?: string }) => tx.walletId === 'wallet_cash');
    const walletBalance = cashTransactions.reduce((balance: number, tx: { type?: string; amount?: number }) => {
      const amount = Number(tx.amount) || 0;
      return balance + (tx.type === 'withdrawal' || tx.type === 'transfer_out' ? -amount : amount);
    }, 0);
    return {
      sales,
      invoiceCounter: Number(localStorage.getItem('gx_invoice_counter_sales') || 0),
      stock: products.find((product: { id?: string }) => product.id === productId)?.quantity,
      walletBalance,
      walletTransactions: cashTransactions,
      cart: parse('gx_current_cart'),
    };
  }, { productId: PRODUCT_ID });
}

async function expectTwoSaleState(page: Page, invoiceNumbers: string[]) {
  const state = await readSaleState(page);
  expect(invoiceNumbers).toEqual(['ACC-000001', 'ACC-000002']);
  expect(state.sales).toHaveLength(2);
  expect(state.sales.map((sale: { invoiceNumber?: string }) => sale.invoiceNumber).sort()).toEqual(invoiceNumbers);
  expect(new Set(state.sales.map((sale: { id?: string }) => sale.id)).size).toBe(2);
  expect(state.invoiceCounter).toBe(2);
  expect(state.stock).toBe(1);
  expect(state.walletBalance).toBe(200);
  expect(state.walletTransactions).toHaveLength(2);
  expect(state.walletTransactions.every((tx: { subType?: string; amount?: number }) => tx.subType === 'sale_cash' && tx.amount === UNIT_PRICE)).toBe(true);
  expect(state.cart).toEqual([]);
}

test.describe('F07 sequential sales on a fresh shop', () => {
  test.beforeEach(async ({ page }) => {
    await openFreshShop(page);
  });

  test('records two sequential UI cash sales with distinct IDs and consistent state', async ({ page }) => {
    const invoiceNumbers = [await completeCashSale(page), await completeCashSale(page)];
    await expectTwoSaleState(page, invoiceNumbers);
  });

  test('keeps the sequence and persisted state when reloading between sales', async ({ page }) => {
    const firstInvoice = await completeCashSale(page);
    await page.reload();
    await expect(page).toHaveURL(/\/pos$/);
    await expect(page.getByRole('button', { name: new RegExp(PRODUCT_NAME) })).toBeVisible();

    const secondInvoice = await completeCashSale(page);
    await expectTwoSaleState(page, [firstInvoice, secondInvoice]);
  });
});
