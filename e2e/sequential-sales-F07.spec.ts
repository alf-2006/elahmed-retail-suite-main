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

async function openFreshShop(page: Page) {
  // Use a real first login. Seed only the initial inventory and ledger once,
  // in the existing document; do not install scripts which reset future sales.
  await seedApp(page);
  await loginAsOwner(page);
  await page.evaluate((state) => {
    for (const [k, v] of Object.entries(state)) {
      if (v === undefined) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(v));
    }
  }, freshShopState);
  // Session binding includes shop settings. Start a fresh authenticated session
  // after configuring the shop, instead of using the previous shop's session.
  await page.evaluate(() => sessionStorage.clear());
  await loginAsOwner(page);
  await page.goto('/pos', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(PRODUCT_NAME, { exact: true }).first()).toBeVisible();
}

async function completeCashSale(page: Page): Promise<string> {
  const before = (await readSaleState(page)).sales.map((s: { id: string }) => s.id);
  await page.getByText(PRODUCT_NAME, { exact: true }).first().click();
  await expect(page.locator('[aria-label="سلة المشتريات"]')).toContainText(PRODUCT_NAME);
  await page.getByRole('button', { name: /إتمام البيع/ }).click();
  await page.getByLabel('المبلغ المدفوع من العميل').fill(String(UNIT_PRICE));
  await page.getByRole('button', { name: /تأكيد الدفع/ }).click();

  await expect.poll(async () => (await readSaleState(page)).sales.length).toBe(before.length + 1);
  const added = (await readSaleState(page)).sales.filter((s: {id: string}) => !before.includes(s.id));
  expect(added).toHaveLength(1);
  expect(added[0].invoiceNumber).toMatch(/^ACC-\d{6}$/);
  const next = page.getByRole('button', { name: /تمت العملية بنجاح/ });
  if (await next.isVisible()) await next.press('Enter').catch(() => {});
  await expect(page.locator('button[aria-label^="إتمام البيع"]')).toBeVisible();
  return added[0].invoiceNumber;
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
    await expect(page.getByText(PRODUCT_NAME, { exact: true }).first()).toBeVisible();

    const secondInvoice = await completeCashSale(page);
    await expectTwoSaleState(page, [firstInvoice, secondInvoice]);
  });
});
