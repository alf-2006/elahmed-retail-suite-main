import { describe, it, expect, beforeEach, vi } from 'vitest';

const transactions: Array<Record<string, unknown>> = [];
const added: Array<Record<string, unknown>> = [];

vi.mock('@/data/walletsData', () => ({
  reversePurchaseInvoicePayments: vi.fn(async () => undefined),
  postPurchaseInvoicePayment: vi.fn(async () => undefined),
}));

import { reversePurchaseInvoicePayments } from '@/data/walletsData';
import { deletePurchaseInvoice, addPurchaseInvoice } from '@/data/purchaseInvoicesData';
import { addSupplier } from '@/data/suppliersData';

describe('purchase invoice deletion', () => {
  beforeEach(() => {
    localStorage.clear();
    transactions.length = 0;
    added.length = 0;
    vi.mocked(reversePurchaseInvoicePayments).mockClear();
  });

  it('reverses wallet payments when an invoice with paid amount is deleted', () => {
    const supplier = addSupplier({ name: 'مورد تجربة', balance: 0 });
    const invoice = addPurchaseInvoice({
      supplierId: supplier.id,
      supplierName: supplier.name,
      invoiceDate: '2026-11-28',
      totalAmount: 300,
      paidAmount: 100,
      paymentMethod: 'cash',
      items: [{ id: 'i1', productName: 'منتج', quantity: 3, unitPrice: 100, totalPrice: 300 }],
      createdBy: 'tester',
    });
    deletePurchaseInvoice(invoice.id);
    expect(reversePurchaseInvoicePayments).toHaveBeenCalledTimes(1);
  });

  it('does nothing for unpaid invoices', () => {
    const invoice = addPurchaseInvoice({
      supplierName: 'مورد تجربة',
      invoiceDate: '2026-11-28',
      totalAmount: 300,
      paidAmount: 0,
      paymentMethod: 'credit',
      items: [{ id: 'i1', productName: 'منتج', quantity: 3, unitPrice: 100, totalPrice: 300 }],
      createdBy: 'tester',
    });
    deletePurchaseInvoice(invoice.id);
    expect(reversePurchaseInvoicePayments).not.toHaveBeenCalled();
  });
});
