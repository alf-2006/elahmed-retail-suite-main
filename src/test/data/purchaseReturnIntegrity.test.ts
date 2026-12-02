import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS as K } from '@/config';
import { addPurchaseInvoice, applyPayment, getPurchaseInvoices, recordSupplierPayment, getTotalUnpaid } from '@/data/purchaseInvoicesData';
import { createPurchaseReturn, getPurchaseReturns, invalidatePurchaseReturnsCache } from '@/data/purchaseReturnsData';
import { invalidateBatchesCache, getBatches } from '@/data/batchesData';
import { addSupplier, getSuppliers, getSupplierTransactions } from '@/data/suppliersData';
import { getTransactions, getWallets } from '@/data/walletsData';

const read = (key: string) => JSON.parse(localStorage.getItem(key) || '[]');
const snapshot = () => Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter(k => k !== 'gx_invoice_counter_return').sort().map(k => [k, localStorage.getItem(k)]));
const input = (invoiceId: string, quantity = 2, requestId?: string) => ({ purchaseInvoiceId: invoiceId, items: [{ purchaseItemId: 'line', quantity }], createdBy: 'tester', requestId });
function seed(paidAmount = 0) {
  localStorage.setItem(K.MOBILE_ACCESSORIES, JSON.stringify([{ id: 'p', name: 'منتج فعلي', quantity: 0, costPrice: 100, sellingPrice: 150 }]));
  const supplier = addSupplier({ name: 'مورد', balance: 0 });
  const invoice = addPurchaseInvoice({ supplierId: supplier.id, supplierName: supplier.name, invoiceDate: '2026-12-01', totalAmount: 300, paidAmount, paymentMethod: paidAmount ? 'cash' : 'credit', items: [{ id: 'line', productId: 'p', productName: 'منتج فعلي', quantity: 3, unitPrice: 100, totalPrice: 300 }], createdBy: 'tester' });
  return invoice;
}
beforeEach(() => {
  delete window.electron;
  localStorage.clear();
  vi.restoreAllMocks();
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
  invalidatePurchaseReturnsCache(); invalidateBatchesCache();
  // Deterministic single-origin Web Locks scheduler, not a production fallback.
  let tail = Promise.resolve();
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (_name: string, _options: unknown, callback: () => unknown) => { const next = tail.then(callback); tail = next.then(() => undefined, () => undefined); return next; } } });
});
afterEach(async () => { await new Promise(resolve => setTimeout(resolve, 80)); vi.restoreAllMocks(); delete window.electron; });
describe('purchase return integrity (real web stores)', () => {
  it('accounting: 300 credit minus return 200 leaves 100 and payment 100 closes invoice and ledger', async () => {
    const invoice = seed();
    expect(read(K.MOBILE_ACCESSORIES)[0].quantity).toBe(3);
    await createPurchaseReturn(input(invoice.id));
    expect(getPurchaseInvoices()[0].remaining).toBe(100);
    expect(getTotalUnpaid()).toBe(100);
    expect(getSuppliers()[0].balance).toBe(100);
    expect(read(K.MOBILE_ACCESSORIES)[0].quantity).toBe(1);
    expect(() => applyPayment(invoice.id, 101)).toThrow('المبلغ أكبر');
    applyPayment(invoice.id, 100);
    expect(getPurchaseInvoices()[0]).toMatchObject({ remaining: 0, paidAmount: 100, status: 'paid' });
    expect(read(K.PURCHASE_INVOICES)[0].remaining).toBe(0);
    expect(getSuppliers()[0].balance).toBe(0);
    expect(getSupplierTransactions().reduce((sum, row) => sum + (row.type === 'purchase' ? row.amount : -row.amount), 0)).toBe(0);
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(getPurchaseInvoices()[0].remaining).toBe(0);
  });
  it('loss: failing the final return record write leaves every persisted leg unchanged', async () => {
    const invoice = seed(200);
    await new Promise(resolve => setTimeout(resolve, 80));
    const before = snapshot();
    const original = localStorage.setItem.bind(localStorage);
    let failed = false;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === K.PURCHASE_RETURNS && !failed) { failed = true; throw new DOMException('full', 'QuotaExceededError'); }
      original(key, value);
    });
    await expect(createPurchaseReturn(input(invoice.id, 3))).rejects.toThrow();
    expect(snapshot()).toEqual(before);
    expect(getBatches()[0].remainingQty).toBe(3);
    expect(getSuppliers()[0].balance).toBe(100);
    expect(getPurchaseReturns()).toHaveLength(0);
    expect((await getTransactions()).filter(row => row.subType === 'purchase_return_refund')).toHaveLength(0);
  });
  it('supplier payment allocates only the net 100, not the original 300', async () => {
    const invoice = seed();
    await createPurchaseReturn(input(invoice.id));
    const result = recordSupplierPayment({ supplierId: invoice.supplierId!, supplierName: invoice.supplierName, amount: 100, createdBy: 'tester' });
    expect(result).toMatchObject({ allocatedToInvoices: 100, openingBalancePaid: 0 });
    expect(getPurchaseInvoices()[0]).toMatchObject({ remaining: 0, status: 'paid' });
    expect(getSuppliers()[0].balance).toBe(0);
  });
  it('cash refund is stored with real product/batch quantities and linked ledger', async () => {
    const invoice = seed(200);
    await new Promise(resolve => setTimeout(resolve, 80));
    const before = (await getWallets())[0].balance;
    const record = await createPurchaseReturn(input(invoice.id, 3, 'cash-return'));
    expect(record).toMatchObject({ supplierDebtReduction: 100, cashRefund: 200 });
    expect(read(K.MOBILE_ACCESSORIES)[0].quantity).toBe(0);
    expect(read(K.BATCHES)[0].remainingQty).toBe(0);
    expect((await getWallets())[0].balance).toBe(before + 200);
    expect(getSuppliers()[0].balance).toBe(0);
    expect(getPurchaseInvoices()[0]).toMatchObject({ remaining: 0, status: 'paid' });
    expect((await getTransactions()).find(row => row.reference === record.id)).toMatchObject({ amount: 200, subType: 'purchase_return_refund' });
  });
  it('double confirmation is rejected while pending, and stable retry is idempotent', async () => {
    const invoice = seed();
    const first = createPurchaseReturn(input(invoice.id, 1, 'same-request'));
    await expect(createPurchaseReturn(input(invoice.id, 1, 'same-request'))).rejects.toThrow('جارٍ');
    await first;
    await createPurchaseReturn(input(invoice.id, 1, 'same-request'));
    expect(getPurchaseReturns()).toHaveLength(1);
    expect(read(K.MOBILE_ACCESSORIES)[0].quantity).toBe(2);
    expect(getSuppliers()[0].balance).toBe(200);
  });
  it('rejects a changed payload reusing a persisted confirmation token', async () => {
    const invoice = seed();
    await createPurchaseReturn(input(invoice.id, 1, 'token'));
    await expect(createPurchaseReturn(input(invoice.id, 2, 'token'))).rejects.toThrow('مرتجع مختلف');
    expect(getPurchaseReturns()).toHaveLength(1);
  });
  it('rereads committed external records and batches rather than overwriting a stale cache', async () => {
    const invoice = seed();
    getPurchaseReturns(); getBatches();
    await createPurchaseReturn(input(invoice.id, 1, 'external'));
    const anotherTabRecord = read(K.PURCHASE_RETURNS)[0];
    invalidatePurchaseReturnsCache();
    await createPurchaseReturn(input(invoice.id, 1, 'second'));
    expect(getPurchaseReturns()).toHaveLength(2);
    expect(read(K.PURCHASE_RETURNS)).toContainEqual(anotherTabRecord);
    expect(getSuppliers()[0].balance).toBe(100);
  });
  it('failed IPC null/false result is never reported as success', async () => {
    for (const reply of [null, false, { success: false, error: 'disk failure' }]) {
      Object.defineProperty(window, 'electron', { configurable: true, value: { ipcRenderer: { sendSync: vi.fn(() => reply) } } });
      await expect(createPurchaseReturn(input('invoice'))).rejects.toThrow();
    }
  });
  it('rejects unsupported cross-tab locking without changing data', async () => {
    const invoice = seed();
    const before = snapshot();
    Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
    await expect(createPurchaseReturn(input(invoice.id))).rejects.toThrow('Web Locks');
    expect(snapshot()).toEqual(before);
  });
  it.each([K.PURCHASE_INVOICES, K.BATCHES, K.MOBILE_ACCESSORIES, K.SUPPLIERS, K.SUPPLIER_TRANSACTIONS, K.WALLET_TRANSACTIONS, 'gx_purchase_return_pending_v1'])('rolls back injection at %s', async keyToFail => {
    const invoice = seed(200);
    await new Promise(resolve => setTimeout(resolve, 80));
    const before = snapshot();
    const original = localStorage.setItem.bind(localStorage);
    let failed = false;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => { if (key === keyToFail && !failed) { failed = true; throw new Error('injected'); } original(key, value); });
    await expect(createPurchaseReturn(input(invoice.id, 3))).rejects.toThrow();
    expect(snapshot()).toEqual(before);
  });
});
