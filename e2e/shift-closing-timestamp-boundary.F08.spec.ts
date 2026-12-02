import { expect, test } from '@playwright/test';
import { expectHealthyPage, loginAsOwner, seedApp } from './support/app';

const closeAt = '2026-12-02T08:00:00.000Z';

/**
 * F08/F25 acceptance scenario.
 *
 * The fixture deliberately uses a same-day cash sale before the close and a
 * cash sale recorded at the close instant. It verifies the next shift uses
 * the close timestamp, not only the Cairo calendar date. No wallet receipt is
 * seeded: the expected cash assertion is based on cash tendered by the sale.
 * Parent should run this with `TZ=Africa/Cairo npx playwright test
 * e2e/shift-closing-timestamp-boundary.F08.spec.ts`.
 */
test('F08: shift closing uses the exact timestamp for same-day cash sales', async ({ page }) => {
  await seedApp(page);
  await page.addInitScript(({ closingAt }) => {
    localStorage.setItem('gx_sales_v2', JSON.stringify([
      {
        id: 'f08-before-close',
        invoiceNumber: 'ACC-F08-001',
        date: '2026-12-02T07:59:59.000Z',
        items: [],
        subtotal: 500,
        discount: 0,
        total: 500,
        totalCost: 0,
        grossProfit: 500,
        marginPct: 100,
        paymentMethod: 'cash',
        employee: 'مالك الاختبار',
        status: 'active',
        voidedAt: null,
      },
      {
        id: 'f08-after-close',
        invoiceNumber: 'ACC-F08-002',
        date: closingAt,
        items: [],
        subtotal: 300,
        discount: 0,
        total: 300,
        totalCost: 0,
        grossProfit: 300,
        marginPct: 100,
        paymentMethod: 'cash',
        employee: 'مالك الاختبار',
        status: 'active',
        voidedAt: null,
      },
    ]));
    localStorage.setItem('gx_shift_closings', JSON.stringify([{
      id: 'f08-close',
      shiftDate: '2026-12-02',
      closedAt: closingAt,
      closedBy: 'مالك الاختبار',
      salesCount: 1,
      salesCash: 500,
      salesCard: 0,
      salesTransfer: 0,
      salesTotal: 500,
      openingCash: 0,
      expectedCash: 500,
      actualCash: 500,
      cashDifference: 0,
      createdAt: closingAt,
    }]));
    localStorage.setItem('gx_wallets', JSON.stringify([]));
    localStorage.setItem('gx_wallet_transactions', JSON.stringify([]));
  }, { closingAt: closeAt });

  await loginAsOwner(page);
  await expectHealthyPage(page, '/shift-closing');

  const salesCard = page.getByText('إجمالي المبيعات', { exact: true }).locator('..');
  const cashCard = page.getByText('نقدي فقط', { exact: true }).locator('..');
  await expect(salesCard).toContainText(/٣٠٠|300/);
  await expect(salesCard).not.toContainText(/٨٠٠|800/);
  await expect(cashCard).toContainText(/٣٠٠|300/);
  await expect(cashCard).not.toContainText(/٨٠٠|800/);
});
