import { expect, test } from '@playwright/test';
import { loginAsOwner, seedApp } from './support/app';

test('F23: real wallet deposit UI reconciles drawer, not bank, and survives closing/reload', async ({ page }) => {
  test.setTimeout(120000);
  await seedApp(page);
  await loginAsOwner(page);
  await page.evaluate(() => {
    localStorage.setItem('gx_wallets', JSON.stringify([
      { id: 'f23-drawer', name: 'درج الاختبار', icon: '💵', color: '', isDefault: true, createdAt: new Date().toISOString() },
      { id: 'f23-bank', name: 'بنك الاختبار', icon: '🏦', color: '', isDefault: false, createdAt: new Date().toISOString() },
    ]));
    localStorage.setItem('gx_wallet_transactions', '[]');
    localStorage.setItem('gx_sales_v2', JSON.stringify([{
      id: 'f23-base-sale', invoiceNumber: 'F23-BASE', date: new Date(Date.now() - 1000).toISOString(),
      items: [], subtotal: 1550, discount: 0, total: 1550, totalCost: 0, grossProfit: 1550,
      marginPct: 100, paymentMethod: 'cash', employee: 'مالك الاختبار', status: 'active', voidedAt: null,
    }]));
    localStorage.setItem('gx_shift_closings', '[]');
  });
  await page.goto('/shift-closing');
  await expect(page.getByText('الرصيد المتوقع', { exact: true }).first().locator('..')).toContainText(/١٬٥٥٠|1,550/);
  await page.goto('/wallets');
  // The hero button is the real quick-deposit action for the default drawer.
  await page.getByRole('button', { name: 'إيداع', exact: true }).first().click();
  let dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('إيداع في درج الاختبار');
  await dialog.locator('input[type="number"]').fill('5000');
  await dialog.getByPlaceholder('سبب العملية...').fill('إيداع نقدي للاختبار');
  await dialog.getByRole('button', { name: 'تأكيد', exact: true }).click();
  await page.getByRole('button', { name: 'تسجيل الإيداع', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const drawerCard = page.getByRole('heading', { name: 'درج الاختبار', exact: true }).locator('xpath=ancestor::div[contains(@class,"overflow-hidden")][1]');
  await drawerCard.getByRole('button', { name: /كشف الحساب/ }).click();
  await expect(drawerCard).toContainText('إيداع نقدي للاختبار');
  await expect(drawerCard).toContainText(/٥٬٠٠٠|5,000/);
  const bankCard = page.getByRole('heading', { name: 'بنك الاختبار', exact: true }).locator('xpath=ancestor::div[contains(@class,"overflow-hidden")][1]');
  await bankCard.getByRole('button', { name: 'إيداع', exact: true }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('إيداع في بنك الاختبار');
  await dialog.locator('input[type="number"]').fill('5000');
  await dialog.getByPlaceholder('سبب العملية...').fill('إيداع بنكي للاختبار');
  await dialog.getByRole('button', { name: 'تأكيد', exact: true }).click();
  await page.getByRole('button', { name: 'تسجيل الإيداع', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const ledger = await page.evaluate(() => JSON.parse(localStorage.getItem('gx_wallet_transactions')!));
  expect(ledger).toHaveLength(2);
  expect(ledger).toEqual(expect.arrayContaining([
    expect.objectContaining({ walletId: 'f23-drawer', amount: 5000, type: 'deposit', subType: 'deposit' }),
    expect.objectContaining({ walletId: 'f23-bank', amount: 5000, type: 'deposit', subType: 'deposit' }),
  ]));
  await page.goto('/shift-closing');
  await expect(page.getByText('الرصيد المتوقع', { exact: true }).first().locator('..')).toContainText(/٦٬٥٥٠|6,550/);
  await page.locator('input[type="number"]').nth(1).fill('6550');
  await page.getByRole('button', { name: 'إقفال الوردية الآن' }).click();
  const confirmation = page.getByRole('heading', { name: 'تأكيد الإقفال' }).locator('..').locator('..');
  await expect(confirmation.getByText('الرصيد المتوقع', { exact: true }).locator('..')).toContainText(/٦٬٥٥٠|6,550/);
  await confirmation.getByRole('button', { name: 'تأكيد الإقفال' }).click();
  await page.reload();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gx_shift_closings')!));
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ salesCash: 1550, expectedCash: 6550, actualCash: 6550, cashDifference: 0 });
  await expect(page.getByText('الرصيد المتوقع', { exact: true }).first().locator('..')).toContainText(/٠ ج\.م|0 ج\.م/);
  await test.info().attach('ledger-and-closing', { body: JSON.stringify({ ledger, saved }, null, 2), contentType: 'application/json' });
});
