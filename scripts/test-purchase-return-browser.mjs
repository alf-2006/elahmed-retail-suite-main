import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const port = Number(process.env.FIFO_TEST_PORT || 5194);
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [path.join(path.dirname(require.resolve('vite/package.json')), 'bin/vite.js'), '--mode', 'web', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: process.cwd(), detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
let serverOutput = '';
server.stdout.on('data', data => { serverOutput += data; });
server.stderr.on('data', data => { serverOutput += data; });
let browser;
try {
  console.log('Starting local-only purchase return browser test');
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error(serverOutput);
    try { if ((await fetch(`${origin}/src/config/storageKeys.ts`)).ok) { ready = true; break; } } catch { /* not ready */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert(ready, 'Local test server did not start');
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/__fifo-test') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="ar"><title>Local purchase return integrity test</title><body>Local fixture only</body></html>' });
    return route.continue();
  });
  const pages = [await context.newPage(), await context.newPage()];
  for (const page of pages) {
    await page.goto(`${origin}/__fifo-test`);
    await page.evaluate(async () => {
      window.fifo = {
        invoices: await import('/src/data/purchaseInvoicesData.ts'),
        returns: await import('/src/data/purchaseReturnsData.ts'),
        suppliers: await import('/src/data/suppliersData.ts'),
        batches: await import('/src/data/batchesData.ts'),
      };
    });
  }
  const invoiceId = await pages[0].evaluate(() => {
    localStorage.clear();
    localStorage.setItem('gx_mobile_accessories_v1', JSON.stringify([{ id: 'p', name: 'Browser fixture', quantity: 0, costPrice: 100, sellingPrice: 150 }]));
    const supplier = window.fifo.suppliers.addSupplier({ name: 'Browser supplier', balance: 0 });
    return window.fifo.invoices.addPurchaseInvoice({ supplierId: supplier.id, supplierName: supplier.name, invoiceDate: '2026-12-01', totalAmount: 300, paidAmount: 0, paymentMethod: 'credit', items: [{ id: 'line', productId: 'p', productName: 'Browser fixture', quantity: 3, unitPrice: 100, totalPrice: 300 }], createdBy: 'local-test' }).id;
  });
  await pages[1].evaluate(() => { window.fifo.returns.getPurchaseReturns(); window.fifo.batches.getBatches(); window.fifo.suppliers.getSuppliers(); });
  const commit = (page, requestId) => page.evaluate(async ({ invoiceId, requestId }) => {
    const record = await window.fifo.returns.createPurchaseReturn({ purchaseInvoiceId: invoiceId, requestId, items: [{ purchaseItemId: 'line', quantity: 1 }], createdBy: 'local-test' });
    return record.id;
  }, { invoiceId, requestId });
  await Promise.all([commit(pages[0], 'tab-one'), commit(pages[1], 'tab-two')]);
  await commit(pages[1], 'tab-one');
  await new Promise(resolve => setTimeout(resolve, 150));
  const states = await Promise.all(pages.map(page => page.evaluate(() => ({
    locks: !!navigator.locks,
    returns: window.fifo.returns.getPurchaseReturns().length,
    invoice: window.fifo.invoices.getPurchaseInvoices()[0].remaining,
    supplier: window.fifo.suppliers.getSuppliers()[0].balance,
    batch: window.fifo.batches.getBatches()[0].remainingQty,
    product: JSON.parse(localStorage.getItem('gx_mobile_accessories_v1'))[0].quantity,
  }))));
  for (const state of states) assert.deepEqual(state, { locks: true, returns: 2, invoice: 100, supplier: 100, batch: 1, product: 1 });
  await pages[0].evaluate(invoiceId => { window.fifo.invoices.applyPayment(invoiceId, 100); }, invoiceId);
  await pages[1].reload();
  const reopened = await pages[1].evaluate(async () => {
    const invoices = await import('/src/data/purchaseInvoicesData.ts');
    const suppliers = await import('/src/data/suppliersData.ts');
    const returns = await import('/src/data/purchaseReturnsData.ts');
    return { remaining: invoices.getPurchaseInvoices()[0].remaining, status: invoices.getPurchaseInvoices()[0].status, supplier: suppliers.getSuppliers()[0].balance, returns: returns.getPurchaseReturns().length };
  });
  assert.deepEqual(reopened, { remaining: 0, status: 'paid', supplier: 0, returns: 2 });
  const result = { success: true, origin, realChromium: true, externalRequestsBlocked: true, simultaneousTabs: states, reopened };
  if (process.env.FIFO_BROWSER_RESULT) await writeFile(process.env.FIFO_BROWSER_RESULT, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
} finally {
  if (browser) await browser.close();
  try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
