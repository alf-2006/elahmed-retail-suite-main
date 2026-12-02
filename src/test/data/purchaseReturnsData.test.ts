import { beforeEach, describe, expect, it, vi } from 'vitest';

const incrementProductQuantity = vi.fn();

vi.mock('@/repositories/productRepository', async () => {
  const actual = await vi.importActual<typeof import('@/repositories/productRepository')>('@/repositories/productRepository');
  return {
    ...actual,
    getAllInventoryProducts: () => [{
      id: 'prod-1', name: 'شاحن اختبار', source: 'mobile_acc', quantity: 10, costPrice: 100, sellingPrice: 150,
    }],
    incrementProductQuantity: (...args: unknown[]) => incrementProductQuantity(...args),
  };
});

import { addPurchaseInvoice, deletePurchaseInvoice } from '@/data/purchaseInvoicesData';
import { getBatches, invalidateBatchesCache } from '@/data/batchesData';
import {
  createPurchaseReturn, getPurchaseReturns, getReturnableQuantity, invalidatePurchaseReturnsCache,
} from '@/data/purchaseReturnsData';
import { addSupplier, getSupplierTransactions, getSuppliers } from '@/data/suppliersData';
import { getTransactions } from '@/data/walletsData';

const waitForLedger = () => new Promise((resolve) => setTimeout(resolve, 60));

function invoiceData(overrides: Record<string, unknown> = {}) {
  const supplier = addSupplier({ name: 'مورد المرتجعات', balance: 0 });
  return {
    supplierId: supplier.id,
    supplierName: supplier.name,
    invoiceDate: '2026-12-01',
    totalAmount: 300,
    paidAmount: 0,
    paymentMethod: 'credit' as const,
    items: [{ id: 'line-1', productId: 'prod-1', productName: 'شاحن اختبار', quantity: 3, unitPrice: 100, totalPrice: 300 }],
    notes: '',
    createdBy: 'tester',
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
  invalidateBatchesCache();
  invalidatePurchaseReturnsCache();
  incrementProductQuantity.mockClear();
});

describe('purchase returns', () => {
  it('reduces the original FIFO batch and supplier debt without touching the wallet for a credit invoice', async () => {
    const invoice = addPurchaseInvoice(invoiceData());
    const batchId = invoice.items[0].batchIds?.[0];
    expect(batchId).toBeTruthy();
    expect(getReturnableQuantity(invoice.items[0])).toBe(3);

    const record = await createPurchaseReturn({
      purchaseInvoiceId: invoice.id,
      items: [{ purchaseItemId: 'line-1', quantity: 2 }],
      createdBy: 'tester',
    });

    expect(record).toMatchObject({ totalAmount: 200, supplierDebtReduction: 200, cashRefund: 0 });
    expect(getPurchaseReturns(invoice.id)).toHaveLength(1);
    expect(getBatches().find((batch) => batch.id === batchId)?.remainingQty).toBe(1);
    expect(incrementProductQuantity).toHaveBeenCalledWith('prod-1', 3);
    expect(incrementProductQuantity).toHaveBeenCalledWith('prod-1', -2);
    expect(getSuppliers()[0].balance).toBe(100);
    expect(getSupplierTransactions().some((transaction) => transaction.type === 'return' && transaction.amount === 200)).toBe(true);
    expect(await getTransactions()).toHaveLength(0);

    await expect(createPurchaseReturn({
      purchaseInvoiceId: invoice.id,
      items: [{ purchaseItemId: 'line-1', quantity: 2 }],
      createdBy: 'tester',
    })).rejects.toThrow('الكمية المتاحة');
  });

  it('refunds only the cash-paid excess after reducing any remaining supplier debt', async () => {
    const invoice = addPurchaseInvoice(invoiceData({ paidAmount: 200, paymentMethod: 'cash' }));
    await waitForLedger();
    const record = await createPurchaseReturn({
      purchaseInvoiceId: invoice.id,
      items: [{ purchaseItemId: 'line-1', quantity: 3 }],
      createdBy: 'tester',
    });
    await waitForLedger();

    expect(record).toMatchObject({ totalAmount: 300, supplierDebtReduction: 100, cashRefund: 200 });
    const transactions = await getTransactions();
    expect(transactions.filter((transaction) => transaction.subType === 'purchase_payment')).toHaveLength(1);
    expect(transactions.find((transaction) => transaction.subType === 'purchase_return_refund')).toMatchObject({
      type: 'deposit', amount: 200, reference: record.id,
    });
    expect(getSuppliers()[0].balance).toBe(0);
  });

  it('refuses an unlinked line instead of guessing which stock batch to remove', async () => {
    const invoice = addPurchaseInvoice(invoiceData({
      items: [{ id: 'line-unlinked', productName: 'بند حر', quantity: 3, unitPrice: 100, totalPrice: 300 }],
    }));

    await expect(createPurchaseReturn({
      purchaseInvoiceId: invoice.id,
      items: [{ purchaseItemId: 'line-unlinked', quantity: 1 }],
      createdBy: 'tester',
    })).rejects.toThrow('ربطه بفاتورة الشراء الأصلية');
    expect(getPurchaseReturns(invoice.id)).toHaveLength(0);
  });

  it('keeps the source invoice when a linked return exists', async () => {
    const invoice = addPurchaseInvoice(invoiceData());
    await createPurchaseReturn({
      purchaseInvoiceId: invoice.id,
      items: [{ purchaseItemId: 'line-1', quantity: 1 }],
      createdBy: 'tester',
    });

    expect(() => deletePurchaseInvoice(invoice.id)).toThrow('لها مرتجع مسجل');
  });
});
