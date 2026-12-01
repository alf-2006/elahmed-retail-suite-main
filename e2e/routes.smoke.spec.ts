import { expect, test } from '@playwright/test';
import { expectHealthyPage, loginAsOwner, seedApp } from './support/app';

const routes = [
  '/',
  '/pos',
  '/sales',
  '/returns',
  '/mobiles',
  '/mobiles/accessories',
  '/mobiles/spare-parts',
  '/computers',
  '/computers/accessories',
  '/computers/spare-parts',
  '/devices',
  '/devices/accessories',
  '/devices/spare-parts',
  '/cars',
  '/cars/spare-parts',
  '/cars/oils',
  '/warehouse',
  '/used-inventory',
  '/maintenance',
  '/maintenance/parts',
  '/installments',
  '/expenses',
  '/damaged',
  '/other-revenue',
  '/settings',
  '/users',
  '/barcodes',
  '/customers',
  '/wallets',
  '/employees',
  '/help',
  '/suppliers',
  '/blacklist',
  '/reminders',
  '/shift-closing',
  '/purchase-invoices',
  '/reports',
  '/diagnostics',
] as const;

test.beforeEach(async ({ page }) => {
  await seedApp(page);
  await loginAsOwner(page);
});

for (const route of routes) {
  test(`opens ${route}`, async ({ page }) => {
    await expectHealthyPage(page, route);
  });
}

// /inventory مسار قديم بيوجّه لصفحة الموبايلات — منفصل عن باقي الصفحات
// لأنه redirect مقصود وليس صفحة مستقلة.
test('redirects the legacy /inventory route to /mobiles', async ({ page }) => {
  await page.goto('/inventory');
  await expect(page).toHaveURL(/\/mobiles$/);
  await expect(page.getByTestId('app-main')).toBeVisible();
  await expect(page.getByTestId('error-boundary')).toHaveCount(0);
});
