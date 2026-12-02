import { expect, test } from '@playwright/test';
import { loginAsOwner, seedApp } from './support/app';

const evidence = '/home/ubuntu/retail-audit/round3/guide';
test.beforeEach(async ({ page }) => {
  await seedApp(page);
  await loginAsOwner(page);
  await page.evaluate(() => {
    localStorage.setItem('gx_mobiles_v2', JSON.stringify([{
      id: 'guide-training-a', name: 'هاتف تدريب أ', model: 'تدريب', brand: 'خيالي',
      category: 'موبايلات', condition: 'new', barcode: '900000000001', quantity: 3,
      oldCostPrice: 60, newCostPrice: 60, salePrice: 100, profitMargin: 40,
      createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z',
    }]));
    // Prevent external print windows; the receipt content/layout is a separate audit axis.
    window.open = () => null;
  });
  await page.addInitScript(() => { window.open = () => null; });
});

test('cashier reminder opens real guides, checklist, FAQ and Arabic anchors', async ({ page }) => {
  await page.goto('/pos');
  await page.getByRole('button', { name: 'افتح دليل الكاشير' }).click();
  await expect(page).toHaveURL(/\/help$/);
  await page.getByRole('button', { name: 'فتح قائمة فحص اليوم الأول' }).click();
  const guide = page.getByTestId('guide-document');
  await expect(guide.getByRole('heading', { name: 'قائمة فحص اليوم الأول' })).toBeVisible();
  await guide.getByRole('checkbox').first().check();
  await expect(guide.getByRole('checkbox').first()).toBeChecked();
  await page.screenshot({ path: `${evidence}/checklist.png`, fullPage: true });
  await guide.getByRole('link', { name: 'التالي: كتيب التدريب' }).click();
  await expect(guide.getByRole('heading', { name: 'كتيب تدريب صاحب المحل والكاشير' })).toBeVisible();
  await guide.getByRole('link', { name: 'خطوات التحقق الآمن' }).click();
  await expect(guide.getByRole('heading', { name: 'ظهرت نتيجة غير واضحة بعد التأكيد' })).toBeInViewport();
  await guide.getByRole('link', { name: 'الفهرس', exact: true }).click();
  await guide.getByRole('link', { name: 'حل مشكلة عدم ظهور المنتج' }).click();
  await expect(guide.getByRole('heading', { name: 'لم أجد المنتج أو لم يعمل الباركود' })).toBeInViewport();
  await page.getByRole('button', { name: 'الأسئلة الشائعة', exact: true }).click();
  await page.getByRole('button', { name: 'كيف أعمل نسخة احتياطية من البيانات؟' }).click();
  await expect(page.getByText(/النسخ التلقائي غير مفعّل افتراضياً/)).toBeVisible();
});

test('first-day fictional cash sale: back preserves cart, one invoice persists and routes work', async ({ page }) => {
  await page.goto('/pos');
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await search.fill('900000000001');
  await search.press('Enter');
  await expect(page.getByText('✅ تمت الإضافة بالباركود').first()).toBeVisible();
  await page.getByRole('button', { name: /^إتمام البيع —/ }).click();
  await expect(page.getByRole('heading', { name: 'إتمام الدفع' })).toBeVisible();
  await page.getByRole('button', { name: 'رجوع إلى السلة', exact: true }).last().click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gx_current_cart') || '[]')[0].qty)).toBe(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gx_sales_v2') || '[]').length)).toBe(0);
  await page.getByRole('button', { name: /^إتمام البيع —/ }).click();
  await page.getByLabel('المبلغ المدفوع من العميل').fill('100');
  await page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }).click();
  await expect(page.getByText('تمت العملية!', { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => ({
    sales: JSON.parse(localStorage.getItem('gx_sales_v2') || '[]'),
    stock: JSON.parse(localStorage.getItem('gx_mobiles_v2') || '[]')[0].quantity,
    cart: JSON.parse(localStorage.getItem('gx_current_cart') || '[]'),
  }));
  expect(saved.sales).toHaveLength(1);
  expect(saved.sales[0].total).toBe(100);
  expect(saved.sales[0].paymentMethod).toBe('cash');
  expect(saved.stock).toBe(2);
  expect(saved.cart).toHaveLength(0);
  await page.goto('/sales');
  await expect(page.getByRole('cell', { name: new RegExp(`^${saved.sales[0].invoiceNumber}`) })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('cell', { name: new RegExp(`^${saved.sales[0].invoiceNumber}`) })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gx_sales_v2') || '[]').length)).toBe(1);
  await page.screenshot({ path: `${evidence}/training-sale.png`, fullPage: true });
  await page.getByTitle('فتح في صفحة المرتجعات', { exact: true }).click();
  await expect(page).toHaveURL(/\/returns\?invoice=/);
  await expect(page.getByRole('button', { name: 'بحث', exact: true })).toBeVisible();
  for (const route of ['/installments', '/shift-closing', '/settings', '/users']) {
    await page.goto(route);
    await expect(page).toHaveURL(new RegExp(`${route}$`));
    await expect(page.getByTestId('app-main')).toBeVisible();
    await expect(page.getByTestId('error-boundary')).toHaveCount(0);
  }
});
