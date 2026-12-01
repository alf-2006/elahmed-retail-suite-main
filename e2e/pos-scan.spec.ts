import { expect, test, type Page } from '@playwright/test';
import { loginAsOwner, seedSampleBackup } from './support/app';

async function cartQty(page: Page): Promise<number> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('gx_current_cart');
    const cart = raw ? JSON.parse(raw) : [];
    return Array.isArray(cart) ? cart.reduce((sum, item) => sum + (Number(item?.qty) || 0), 0) : 0;
  });
}

test.beforeEach(async ({ page }) => {
  await seedSampleBackup(page);
  await loginAsOwner(page);
});

test('adds a product by scanning its barcode with leading zeros typed', async ({ page }) => {
  await page.goto('/pos');
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await expect(search).toBeVisible();
  expect(await cartQty(page)).toBe(0);

  // الباركود المخزّن 6901234567890 — الكاشير بيكتبه بالأصفار البادئة
  await search.fill('0006901234567890');
  await search.press('Enter');

  await expect(page.getByText('✅ تمت الإضافة بالباركود').first()).toBeVisible();
  expect(await cartQty(page)).toBe(1);
  await expect(search).toHaveValue('');
});

test('shows a clear error for an unknown barcode and keeps the cart empty', async ({ page }) => {
  await page.goto('/pos');
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await search.fill('0000000000001');
  await search.press('Enter');
  await expect(page.getByText('لا يوجد منتج مطابق').first()).toBeVisible();
  expect(await cartQty(page)).toBe(0);
});

test('adds a product by typing part of its name', async ({ page }) => {
  await page.goto('/pos');
  const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
  await search.fill('Samsung Galaxy S24 Ultra');
  await search.press('Enter');
  await expect(page.getByText('✅ تمت الإضافة').first()).toBeVisible();
  expect(await cartQty(page)).toBe(1);
});
