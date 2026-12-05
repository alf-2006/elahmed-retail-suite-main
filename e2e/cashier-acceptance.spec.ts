import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { loginAsOwner, seedApp, seedSampleBackup } from './support/app';
const evidence = process.env.CASHIER_EVIDENCE_DIR || 'test-results/cashier-evidence';
const productId = 'cashier-255-synthetic';
const productName = 'هاتف اختبار اصطناعي 255';
const barcode = '6901234567890';
async function sales(page: Page) { return page.evaluate(() => JSON.parse(localStorage.getItem('gx_sales_v2') || '[]')); }
async function cart(page: Page) { return page.evaluate(() => JSON.parse(localStorage.getItem('gx_current_cart') || '[]')); }
async function addProduct(page: Page) {
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await search.fill('6901234567890'); await search.press('Enter');
  await expect.poll(async () => (await cart(page)).length).toBe(1);
}
async function payment(page: Page) { await page.getByRole('button', { name: /إتمام البيع —/ }).click(); }
test.beforeEach(async ({ page, context }) => {
  mkdirSync(evidence, { recursive: true });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:(?:4173|4765)(?:\/|$))/, route => route.abort());
});
const quotaTest = 'تعذر الحفظ يبقي السلة وتنجح إعادة المحاولة مرة واحدة';
test.describe('رحلة موظف المبيعات', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    await seedSampleBackup(page);
    // Install before the app captures setItem. Inject only in the quota recovery test.
    if (testInfo.title === quotaTest) {
      await page.addInitScript(() => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
          if (key === 'gx_sales_v2' && (window as unknown as { failSale?: boolean }).failSale) {
            throw new DOMException('Test quota exceeded', 'QuotaExceededError');
          }
          return original.call(this, key, value);
        };
      });
    }
    await page.goto('/login');
    await page.getByTestId('login-username').fill('fatma_sales');
    await page.getByTestId('login-password').fill('fatma2024');
    await page.getByTestId('login-submit').click();
    await expect(page).toHaveURL(/\/$/); await page.goto('/pos');
  });
test('رحلة كاشير عربي: خطأ بحث، نقص دفع، رجوع، بيع، إعادة طباعة، بيع جديد، إعادة تحميل دون تكرار', async ({ page }) => {
  const before = await sales(page);
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await search.fill('0000000000001'); await search.press('Enter');
  await expect(page.getByText('لا يوجد منتج مطابق').first()).toBeVisible(); expect(await cart(page)).toHaveLength(0);
  await addProduct(page); await page.screenshot({ path: `${evidence}/01-cart.png`, fullPage: true });
  await payment(page);
  await page.getByLabel('المبلغ المدفوع من العميل').fill('1');
  await expect(page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' })).toBeDisabled();
  await expect(page.getByText('المبلغ غير كافٍ')).toBeVisible();
  await page.screenshot({ path: `${evidence}/02-insufficient-payment.png`, fullPage: true });
  await page.keyboard.press('Escape'); expect(await cart(page)).toHaveLength(1);
  await payment(page); await page.getByLabel('المبلغ المدفوع من العميل').fill('45000');
  // Rapid confirmations are sent in the same browser task to exercise the stale state boundary.
  await page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }).evaluate(button => { (button as HTMLButtonElement).click(); (button as HTMLButtonElement).click(); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); });
  await expect(page.getByRole('region', { name: 'تمت العملية بنجاح' })).toBeVisible();
  expect(await sales(page)).toHaveLength(before.length + 1); expect(await cart(page)).toHaveLength(0);
  await page.screenshot({ path: `${evidence}/03-success.png`, fullPage: true });
  const persisted = await sales(page);
  const newSale = persisted.find((sale: { id: string }) => !before.some((old: { id: string }) => old.id === sale.id));
  await page.getByRole('button', { name: /إعادة طباعة الفاتورة/ }).click();
  const frame = page.frameLocator('#gx-print-frame');
  await expect(frame.locator('body')).toContainText(newSale.invoiceNumber);
  await expect(frame.locator('html')).toHaveAttribute('dir', 'rtl');
  expect(await sales(page)).toEqual(persisted);
  await page.getByRole('button', { name: 'بدء بيع جديد' }).click();
  await expect(page.getByText('السلة فارغة')).toBeVisible(); expect(await sales(page)).toEqual(persisted);
  await page.reload(); await expect(page.getByText('السلة فارغة')).toBeVisible(); expect(await sales(page)).toEqual(persisted);
  await page.goto('/sales'); await expect(page.getByText(newSale.invoiceNumber).first()).toBeVisible();
  await page.screenshot({ path: `${evidence}/04-sales-history.png`, fullPage: true });
});
test(quotaTest, async ({ page }) => {
  const before = await sales(page); await addProduct(page); await payment(page);
  await page.evaluate(() => { (window as unknown as { failSale: boolean }).failSale = true; });
  await page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }).click();
  await expect(page.getByText('تعذر حفظ البيع', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/لا تمسح بيانات المتصفح/).first()).toBeVisible();
  expect(await sales(page)).toEqual(before); expect(await cart(page)).toHaveLength(1);
  await page.screenshot({ path: `${evidence}/05-save-error-after.png`, fullPage: true });
  await page.evaluate(() => { (window as unknown as { failSale: boolean }).failSale = false; });
  await payment(page); await page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }).click();
  await expect(page.getByRole('region', { name: 'تمت العملية بنجاح' })).toBeVisible(); expect(await sales(page)).toHaveLength(before.length + 1);
});
test('تعذر الطباعة لا يعيد تسجيل البيع وإعادة الطباعة تعيد نفس رقم الفاتورة', async ({ page }) => {
  const before = await sales(page); await addProduct(page);
  await page.evaluate(() => {
    const original = document.body.appendChild.bind(document.body); const open = window.open;
    (window as unknown as { restorePrint: () => void }).restorePrint = () => { document.body.appendChild = original; window.open = open; };
    document.body.appendChild = function<T extends Node>(node: T): T { if (node instanceof HTMLIFrameElement) throw new Error('Blocked test print frame'); return original(node) as T; };
    window.open = () => null;
  });
  await payment(page); await page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }).click();
  await expect(page.getByRole('region', { name: 'تمت العملية بنجاح' })).toBeVisible();
  await expect(page.getByText(/تم البيع لكن تعذرت طباعة الفاتورة/).first()).toBeVisible();
  expect(await sales(page)).toHaveLength(before.length + 1); expect(await cart(page)).toHaveLength(0);
  await page.screenshot({ path: `${evidence}/06-print-error.png`, fullPage: true });
  await page.getByRole('button', { name: /إعادة طباعة الفاتورة/ }).click();
  await expect(page.getByText('تعذرت إعادة طباعة الفاتورة', { exact: true }).first()).toBeVisible();
  const persisted = await sales(page); expect(persisted).toHaveLength(before.length + 1);
  await page.evaluate(() => (window as unknown as { restorePrint: () => void }).restorePrint());
  await page.getByRole('button', { name: /إعادة طباعة الفاتورة/ }).click();
  const newSale = persisted.find((sale: { id: string }) => !before.some((old: { id: string }) => old.id === sale.id));
  await expect(page.frameLocator('#gx-print-frame').locator('body')).toContainText(newSale.invoiceNumber);
  expect(await sales(page)).toEqual(persisted);
});

});

// #255: browser input only; evaluate is used solely to READ persisted storage.
type PersistedSale = { id: string; invoiceNumber: string; items: Array<{ productId: string; qty: number }> };
async function persistedState(page: Page) {
  return page.evaluate(() => ({
    cartRaw: localStorage.getItem('gx_current_cart'),
    salesRaw: localStorage.getItem('gx_sales_v2'),
    cart: JSON.parse(localStorage.getItem('gx_current_cart') || '[]'),
    sales: JSON.parse(localStorage.getItem('gx_sales_v2') || '[]'),
  }));
}
async function realCardClick(page: Page) {
  const card = page.getByRole('button', { name: new RegExp(`^${productName} —`) });
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  if (!box) throw new Error('Product card has no actual screen position');
  // Do not use locator.click(): it waits for aria-disabled to clear, hiding the regression.
  // This hits the real screen position, including any protective overlay introduced by a fix.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
async function realBarcodeScan(page: Page) {
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await expect(search).toBeVisible();
  const box = await search.boundingBox();
  if (!box) throw new Error('Barcode input has no actual screen position');
  // A real scanner supplies keyboard events. No fill(), dispatchEvent(), DOM click or mock.
  // Coordinate focus also allows a deliberately disabled input in the success state.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.type(barcode, { delay: 10 });
  await page.keyboard.press('Enter');
}
async function completeRealSale(page: Page) {
  await payment(page);
  await page.getByLabel('المبلغ المدفوع من العميل').fill('45000');
  await page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }).click();
  await expect(page.getByRole('region', { name: 'تمت العملية بنجاح' })).toBeVisible();
  await expect.poll(() => cart(page)).toEqual([]);
}
function assertSingleQuantity(sale: PersistedSale) {
  expect(sale.invoiceNumber).toBeTruthy();
  expect(sale.items).toHaveLength(1);
  expect(sale.items[0].productId).toBe(productId);
  expect(sale.items[0].qty).toBe(1);
}
test.describe('حدود سلة العميل التالي', () => {
  test.beforeEach(async ({ page }) => {
    // Existing local test-account fixture; login uses the real form and password verifier.
    // Never seed a production session or load a customer backup.
    await seedApp(page);
    await page.addInitScript(({ id, name, code }) => {
      if (localStorage.getItem('__cashier_255_seed__')) return;
      localStorage.setItem('gx_mobiles_v2', JSON.stringify([{
        id, name, barcode: code, deviceType: 'mobile', category: 'موبايلات',
        condition: 'new', quantity: 10, oldCostPrice: 100, newCostPrice: 100,
        salePrice: 43990, supplier: '', serialNumber: '', taxExcluded: false,
        createdAt: '2026-03-28T08:00:00.000Z', updatedAt: '2026-03-28T08:00:00.000Z',
      }]));
      localStorage.setItem('gx_sales_v2', '[]');
      localStorage.setItem('gx_current_cart', '[]');
      localStorage.setItem('__cashier_255_seed__', 'true');
    }, { id: productId, name: productName, code: barcode });
    await loginAsOwner(page);
    await page.goto('/pos');
  });

for (const route of [
  { caseId: '255-CLICK', title: 'نقر حقيقي على موضع بطاقة المنتج', input: realCardClick },
  { caseId: '255-BARCODE', title: 'barcode keyboard+Enter الحقيقي', input: realBarcodeScan },
]) {
  test(`[${route.caseId}] شاشة النجاح تمنع ${route.title}؛ بيع جديد يعيد المسار بفاتورة وحيدة وكمية 1`, async ({ page }, testInfo) => {
    const baseline = await sales(page);
    expect(baseline).toEqual([]);
    // Initial positive control proves that the fixture and exact input path work.
    await route.input(page);
    await expect.poll(() => cart(page)).toMatchObject([{ product: { id: productId }, qty: 1 }]);
    await completeRealSale(page);
    const before = await persistedState(page);
    expect(before.sales).toHaveLength(1);
    assertSingleQuantity(before.sales[0]);
    expect(before.cart).toEqual([]);

    // Negative control: keep the success screen open and use the exact same physical input.
    await route.input(page);
    await page.waitForTimeout(500); // let React effects and persistence settle after real input
    const after = await persistedState(page);
    const record = { caseId: route.caseId, input: route.title, before, after,
      unchangedCart: before.cartRaw === after.cartRaw,
      unchangedInvoices: before.salesRaw === after.salesRaw };
    const evidencePath = `${evidence}/${route.caseId}-success-input.json`;
    writeFileSync(evidencePath, JSON.stringify(record, null, 2) + '\n');
    await testInfo.attach(`${route.caseId}-persisted-state`, { path: evidencePath, contentType: 'application/json' });
    await page.screenshot({ path: `${evidence}/${route.caseId}-success-input.png`, fullPage: true });
    expect.soft(after.salesRaw, `${route.caseId}: no duplicate or changed invoice during success`).toBe(before.salesRaw);
    expect.soft(after.sales, `${route.caseId}: exactly one invoice before a new sale`).toHaveLength(1);
    await expect(page.getByRole('region', { name: 'تمت العملية بنجاح' })).toBeVisible();
    expect(after.cartRaw, `${route.caseId}: success input must not change persisted cart`).toBe(before.cartRaw);
    expect(after.cart).toEqual([]);

    // Post-fix positive control: explicit new sale must unlock this route again.
    // No direct storage reset: a contaminated cart must fail above, not be concealed.
    await page.getByRole('button', { name: 'بدء بيع جديد' }).click();
    await expect(page.getByRole('region', { name: 'تمت العملية بنجاح' })).toHaveCount(0);
    expect(await cart(page)).toEqual([]);
    expect(await sales(page)).toEqual(before.sales);
    await route.input(page);
    await expect.poll(() => cart(page)).toMatchObject([{ product: { id: productId }, qty: 1 }]);
    await completeRealSale(page);
    const final = await persistedState(page);
    expect(final.sales).toHaveLength(2);
    const added = final.sales.filter((sale: PersistedSale) => !before.sales.some((old: PersistedSale) => old.id === sale.id));
    expect(added).toHaveLength(1); // one invoice per intentional checkout, never a duplicate
    assertSingleQuantity(added[0]);
    expect(added[0].invoiceNumber).not.toBe(before.sales[0].invoiceNumber);
    expect(final.sales.find((sale: PersistedSale) => sale.id === before.sales[0].id)).toEqual(before.sales[0]);
    expect(final.cart).toEqual([]);
    await page.reload();
    expect(await cart(page)).toEqual([]);
    expect(await sales(page)).toEqual(final.sales);
    writeFileSync(`${evidence}/${route.caseId}-positive-control.json`, JSON.stringify({ caseId: route.caseId, final }, null, 2) + '\n');
  });
}
});
