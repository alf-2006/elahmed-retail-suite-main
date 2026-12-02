import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import {
  addAndPrepareCashPayment, captureReadOnlyNetwork, openIndependentCashiers,
  readState, seedF30, summarize, uiOutcome, UNIT_PRICE,
} from '../docs/qa/dec-2026/f30-browser/fixtures';

for (const scenario of [
  { name: 'two independent cash confirmations consume two stocked units', quantity: 5, expectedSales: 2 },
  { name: 'last unit allows one cash sale and rejects the second cashier', quantity: 1, expectedSales: 1 },
]) {
  test(scenario.name, async ({ page, context }, testInfo) => {
    const messages: unknown[] = [];
    await captureReadOnlyNetwork(context, messages);
    page.on('pageerror', error => messages.push({ type: 'pageerror', text: error.message }));
    await seedF30(page, scenario.quantity);
    const cashiers = await openIndependentCashiers(page);
    // Both empty React carts were mounted before any item was added. No cart
    // persistence edits, artificial locks, injected delays, or forced faults.
    await Promise.all(cashiers.map(addAndPrepareCashPayment));
    const initial = await readState(page);
    expect(initial.sales).toHaveLength(21);
    expect(initial.mobiles.find((item) => item.id === 'mob-001')?.quantity).toBe(scenario.quantity);
    await Promise.all(cashiers.map((cashier, index) => cashier.screenshot({
      path: testInfo.outputPath(`cashier-${index + 1}-ready.png`), fullPage: true,
    })));

    const confirmationsStartedAt = new Date().toISOString();
    // These are two legitimate clicks on separate enabled payment controls.
    // Print is not stubbed; system Chromium handles the browser print path.
    await Promise.all(cashiers.map(cashier => cashier.getByRole('button', {
      name: 'تأكيد الدفع وإتمام البيع', exact: true,
    }).click()));
    await expect.poll(async () => {
      const settled = await Promise.all(cashiers.map(async cashier =>
        await cashier.getByRole('region', { name: 'تمت العملية بنجاح', exact: true }).isVisible()
        || await cashier.getByRole('button', { name: /^إتمام البيع(?: —|$)/ }).isVisible()));
      return settled.every(Boolean);
    }, { message: 'both cashier confirmations should settle into success or a stock rejection' }).toBe(true);
    const confirmationsSettledAt = new Date().toISOString();
    const outcomes = await Promise.all(cashiers.map(uiOutcome));
    const settled = await readState(page);
    await Promise.all(cashiers.map((cashier, index) => cashier.screenshot({
      path: testInfo.outputPath(`cashier-${index + 1}-outcome.png`), fullPage: true,
    })));

    await Promise.all(cashiers.map(cashier => cashier.reload()));
    await Promise.all(cashiers.map(cashier => expect(cashier.getByTestId('app-main')).toBeVisible()));
    const reloaded = await readState(page);
    const reloadOutcomes = await Promise.all(cashiers.map(uiOutcome));
    await Promise.all(cashiers.map((cashier, index) => cashier.screenshot({
      path: testInfo.outputPath(`cashier-${index + 1}-reload.png`), fullPage: true,
    })));

    await page.goto('/wallets');
    await expect(page.getByTestId('app-main')).toBeVisible();
    await expect(page.getByText('إجمالي الرصيد الكلي المتاح')).toBeVisible();
    await page.getByRole('button', { name: /كشف الحساب/ }).click();
    await expect(page.getByText(/Sale /).first()).toBeVisible();
    const walletUiText = await page.locator('body').innerText();
    await page.screenshot({ path: testInfo.outputPath('drawer-ledger-and-total.png'), fullPage: true });
    await page.goto('/sales');
    await expect(page.getByTestId('app-main')).toBeVisible();
    const salesUiText = await page.locator('body').innerText();
    await page.screenshot({ path: testInfo.outputPath('reloaded-sales-history.png'), fullPage: true });

    const summary = summarize(initial, settled);
    const reloadSummary = summarize(initial, reloaded);
    const evidence = {
      label: process.env.F30_LABEL || 'local', scenario, repeatIndex: testInfo.repeatEachIndex,
      execution: 'real React POS, localStorage fallback, isolated compiled Vite --mode web bundle; system Chromium headless',
      initialSeedOnly: true, externalRequestsBlocked: true, printingStubbed: false,
      confirmationsStartedAt, confirmationsSettledAt,
      initial, settled, reloaded, summary, reloadSummary, outcomes, reloadOutcomes,
      walletUiText, salesUiText, messages,
    };
    const evidencePath = testInfo.outputPath('evidence.json');
    writeFileSync(evidencePath, JSON.stringify(evidence, null, 2) + '\n');
    await testInfo.attach('F30 browser outcomes and actual persisted totals', { path: evidencePath, contentType: 'application/json' });
    console.log(`F30_RESULT ${JSON.stringify({ label: evidence.label, scenario: scenario.name, repeat: testInfo.repeatEachIndex, ...summary, newSales: undefined, cashEntries: undefined })}`);

    // Assertions run after evidence collection so a genuine baseline failure
    // retains observed receipts, stock, drawer movements, UI and reload state.
    expect(summary.newReceiptCount).toBe(scenario.expectedSales);
    expect(summary.distinctInvoiceCount).toBe(scenario.expectedSales);
    expect(outcomes.filter(outcome => outcome.successVisible)).toHaveLength(scenario.expectedSales);
    expect(summary.stockAfter).toBe(scenario.quantity - scenario.expectedSales);
    expect(summary.cashEntryCount).toBe(scenario.expectedSales);
    expect(summary.actualSaleTotal).toBe(UNIT_PRICE * scenario.expectedSales);
    expect(summary.actualLedgerDepositTotal).toBe(UNIT_PRICE * scenario.expectedSales);
    expect(summary.drawerBalanceFromActualLedger).toBe(UNIT_PRICE * scenario.expectedSales);
    for (const sale of summary.newSales) {
      expect(sale.total).toBe(UNIT_PRICE);
      expect(sale.paymentMethod).toBe('cash');
      expect(sale.items).toHaveLength(1);
      expect(sale.items[0].qty).toBe(1);
      const entries = summary.cashEntries.filter((entry) => entry.reference === sale.id);
      expect(entries).toHaveLength(1);
      expect(entries[0].amount).toBe(sale.total);
    }
    expect(reloaded.sales).toEqual(settled.sales);
    expect(reloaded.transactions).toEqual(settled.transactions);
    expect(reloadSummary.stockAfter).toBe(summary.stockAfter);
    if (scenario.expectedSales === 2) {
      expect(reloadSummary.persistedCartQty).toBe(0);
      for (const outcome of reloadOutcomes) expect(outcome.bodyText).toContain('السلة فارغة');
    } else {
      const rejected = outcomes.find(outcome => !outcome.successVisible);
      expect(rejected?.bodyText).toMatch(/مخزون|المخزون|متوفر|كمية|الكمية/);
    }
    await cashiers[1].close();
  });
}
