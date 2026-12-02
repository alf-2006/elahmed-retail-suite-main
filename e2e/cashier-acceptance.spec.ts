import { expect, test, type Page } from '@playwright/test';
import { seedSampleBackup } from './support/app';
const evidence = '/home/ubuntu/retail-audit/round3/cashier';
async function sales(page: Page) { return page.evaluate(() => JSON.parse(localStorage.getItem('gx_sales_v2') || '[]')); }
async function cart(page: Page) { return page.evaluate(() => JSON.parse(localStorage.getItem('gx_current_cart') || '[]')); }
async function addProduct(page: Page) {
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await search.fill('6901234567890'); await search.press('Enter');
  await expect.poll(async () => (await cart(page)).length).toBe(1);
}
async function payment(page: Page) { await page.getByRole('button', { name: /إتمام البيع —/ }).click(); }
test.beforeEach(async ({ page, context }) => {
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:4765(?:\/|$))/, route => route.abort());
  await seedSampleBackup(page);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'gx_sales_v2' && (window as unknown as { failSale?: boolean }).failSale) throw new DOMException('Test quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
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
test('تعذر الحفظ يبقي السلة وتنجح إعادة المحاولة مرة واحدة', async ({ page }) => {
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
