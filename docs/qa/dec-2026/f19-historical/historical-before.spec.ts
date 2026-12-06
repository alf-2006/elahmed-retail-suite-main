import { expect, test } from '@playwright/test';
import { seedApp, loginAsOwner } from '../../../../e2e/support/app';
import { writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

// Executes against the unchanged build:web output. No checkout handler is imported,
// called, replaced or patched. The repository's synthetic login helper is reused;
// no credentials, storage-state dumps, database exports or browser profiles emitted.
const output = path.resolve(process.env.F19_OUTPUT_DIR ?? __dirname);
// The former immutable historical worktree is not present in this repository.
// Run this repaired scenario against the checked-out current source/build
// rather than silently resolving a nonexistent ../historical directory.
const root = path.resolve(__dirname, '../../../..');
const cases = [
  { id: 'due150-tender999999999', due: 150, tender: '999999999' },
  { id: 'due180-tender999999999', due: 180, tender: '999999999' },
  { id: 'due180-tender999999999999', due: 180, tender: '999999999999' },
];
for (const c of cases) test(c.id, async ({ page, context }) => {
  const record: Record<string, unknown> = { case: c, observedAt: new Date().toISOString(), actions: 'ordinary UI cash entry, single confirm, close tab/reopen, public sales/drawer/stock pages' };
  const served = new Map<string, unknown>();
  const pending: Promise<void>[] = [];
  context.on('response', response => {
    const pathname = new URL(response.url()).pathname;
    if (response.status() !== 200 || !pathname.startsWith('/assets/') || !pathname.endsWith('.js')) return;
    pending.push((async () => {
      const body = await response.body();
      const disk = readFileSync(path.join(root, 'dist', pathname));
      served.set(pathname, { sha256: createHash('sha256').update(body).digest('hex'), matchesBuiltDisk: body.equals(disk) });
    })().catch(error => { served.set(pathname, { captureError: String(error).split('\n')[0] }); }));
  });
  // Fixture-only writes, once per fresh isolated browser context, before login.
  // The normal public UI is the sole cause of every sale/ledger/stock mutation.
  await seedApp(page);
  await page.addInitScript(({ due }) => {
    if (localStorage.getItem('__f19_fixture__')) return;
    const now = '2026-01-01T00:00:00.000Z';
    localStorage.setItem('gx_mobiles_v2', JSON.stringify([{
      id: 'f19-synthetic-phone', name: 'F19 synthetic phone', model: 'fixture',
      barcode: 'F190001', category: 'mobiles', source: 'mobile', condition: 'new',
      quantity: 2, salePrice: due, costPrice: 100, newCostPrice: 100,
      supplier: 'fixture', createdAt: now, updatedAt: now, deletedAt: null,
    }]));
    localStorage.setItem('gx_product_batches_v1', JSON.stringify([{
      id: 'f19-synthetic-batch', productId: 'f19-synthetic-phone', inventoryType: 'mobiles',
      productName: 'F19 synthetic phone', costPrice: 100, salePrice: due,
      quantity: 2, remainingQty: 2, purchaseDate: now, supplier: 'fixture',
      notes: '', createdAt: now, updatedAt: now,
    }]));
    localStorage.setItem('gx_wallets', JSON.stringify([{
      id: 'f19-synthetic-cash', name: 'F19 synthetic cash', type: 'cash', balance: 0,
      isDefault: true, createdAt: now, updatedAt: now,
    }]));
    for (const key of ['gx_sales_v2', 'gx_stock_movements_v2', 'gx_audit_logs_v2',
      'gx_wallet_transactions', 'gx_computers_v2', 'gx_devices_v2', 'gx_warehouse_items',
      'gx_customers', 'gx_suppliers', 'gx_returns_v2', 'gx_expenses_v1', 'gx_blacklist']) {
      localStorage.setItem(key, '[]');
    }
    localStorage.setItem('gx_invoice_counter_sales', '7');
    localStorage.setItem('gx_migration_batches_done', 'true');
    localStorage.setItem('__f19_fixture__', 'true');
  }, { due: c.due });
  try {
    await loginAsOwner(page);
    // Do not replace window.print, DOM append, handlers, validators or app modules.
    await page.goto('/wallets');
    await expect(page.getByRole('heading', { name: 'F19 synthetic cash' })).toBeVisible();
    const cashCard = page.getByRole('heading', { name: 'F19 synthetic cash' }).locator('xpath=../../..');
    record.beforeDrawerText = await cashCard.innerText();
    await page.goto('/mobiles');
    const beforeStock = page.locator('tr').filter({ hasText: 'F19 synthetic phone' });
    await expect(beforeStock).toHaveCount(1);
    record.beforeStockRow = await beforeStock.innerText();
    await page.goto('/sales');
    await expect(page.getByText('لا توجد فواتير', { exact: true })).toBeVisible();
    record.beforeSales = 'لا توجد فواتير';
    await page.goto('/pos');
    const search = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
    await search.fill('F190001');
    await search.press('Enter');
    await page.getByRole('button', { name: /إتمام البيع —/ }).click();
    const input = page.getByLabel('المبلغ المدفوع من العميل');
    await expect(input).toHaveValue(String(c.due));
    // Real keystrokes into the unmodified input, rather than setting DOM values.
    await input.click();
    await input.press('ControlOrMeta+A');
    await input.pressSequentially(c.tender, { delay: 30 });
    record.visibleTender = await input.inputValue();
    record.inputMax = await input.getAttribute('max');
    const panel = page.getByRole('heading', { name: 'إتمام الدفع' }).locator('xpath=../..');
    record.paymentPanelText = await panel.innerText();
    const confirm = page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' });
    record.confirmEnabled = await confirm.isEnabled();
    await panel.screenshot({ path: path.join(output, `${c.id}-payment.png`) });
    if (!(await confirm.isEnabled()) || await input.inputValue() !== c.tender) {
      record.blockedByPublicUI = true;
    } else {
      await confirm.click();
      const success = page.getByRole('button', { name: 'تمت العملية بنجاح - اضغط للمتابعة' });
      await expect(success).toBeVisible();
      record.successPanelText = await success.innerText();
      await success.screenshot({ path: path.join(output, `${c.id}-success.png`) });
    }
    // Reopen a new tab without seed scripts. Session is not injected/restored.
    await page.close();
    const reopened = await context.newPage();
    await loginAsOwner(reopened);
    await reopened.goto('/sales');
    await expect(reopened.locator('tbody tr')).toHaveCount(1);
    record.reopenedSalesText = await reopened.locator('table').innerText();
    await reopened.locator('table').screenshot({ path: path.join(output, `${c.id}-reopened-sales.png`) });
    await reopened.goto('/wallets');
    await expect(reopened.getByRole('heading', { name: 'F19 synthetic cash' })).toBeVisible();
    const statement = reopened.getByRole('button', { name: /كشف الحساب/ });
    await statement.click();
    const reopenedCash = statement.locator('xpath=..');
    record.reopenedDrawerText = await reopenedCash.innerText();
    await reopenedCash.screenshot({ path: path.join(output, `${c.id}-reopened-drawer.png`) });
    await reopened.goto('/mobiles');
    const stock = reopened.locator('tr').filter({ hasText: 'F19 synthetic phone' });
    await expect(stock).toHaveCount(1);
    record.reopenedStockTable = await reopened.locator('table').innerText();
    await stock.screenshot({ path: path.join(output, `${c.id}-reopened-stock.png`) });
    await stock.getByTitle('عرض الدفعات').click();
    const batches = reopened.getByRole('heading', { name: 'سجل الدفعات النشطة' }).locator('xpath=../../..');
    await expect(batches).toBeVisible();
    record.reopenedBatchText = await batches.innerText();
    await batches.screenshot({ path: path.join(output, `${c.id}-reopened-batch.png`) });
    await Promise.all(pending);
    record.servedJavaScript = Object.fromEntries(served);
  } finally {
    writeFileSync(path.join(output, `${c.id}.json`), JSON.stringify(record, null, 2) + '\n');
  }
});
