import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('@/data/walletsData', () => ({
  reversePurchaseInvoicePayments: vi.fn(async () => undefined),
  postPurchaseInvoicePayment: vi.fn(async () => undefined),
}));
vi.mock('@/repositories/productRepository', () => ({
  incrementProductQuantity: vi.fn(),
  getAllInventoryProducts: () => [],
}));

import { incrementProductQuantity } from '@/repositories/productRepository';
import { addPurchaseInvoice, deletePurchaseInvoice } from '@/data/purchaseInvoicesData';

describe('purchase invoice stock linking', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(incrementProductQuantity).mockClear();
  });

  it('increases stock of linked products on save', () => {
    addPurchaseInvoice({
      supplierName: 'مورد',
      invoiceDate: '2026-11-29',
      totalAmount: 500,
      paidAmount: 0,
      paymentMethod: 'cash',
      items: [
        { id: 'i1', productId: 'p-1', productName: 'ايفون', quantity: 3, unitPrice: 100, totalPrice: 300 },
        { id: 'i2', productId: 'p-2', productName: 'كيبل', quantity: 2, unitPrice: 100, totalPrice: 200 },
      ],
      createdBy: 'tester',
    });
    expect(incrementProductQuantity).toHaveBeenCalledWith('p-1', 3);
    expect(incrementProductQuantity).toHaveBeenCalledWith('p-2', 2);
  });

  it('does not touch stock for free-text items', () => {
    addPurchaseInvoice({
      supplierName: 'مورد',
      invoiceDate: '2026-11-29',
      totalAmount: 100,
      paidAmount: 0,
      paymentMethod: 'cash',
      items: [{ id: 'i1', productName: 'منتج حر', quantity: 5, unitPrice: 20, totalPrice: 100 }],
      createdBy: 'tester',
    });
    expect(incrementProductQuantity).not.toHaveBeenCalled();
  });

  it('removes stock again when the invoice is deleted', () => {
    const invoice = addPurchaseInvoice({
      supplierName: 'مورد',
      invoiceDate: '2026-11-29',
      totalAmount: 300,
      paidAmount: 0,
      paymentMethod: 'cash',
      items: [{ id: 'i1', productId: 'p-1', productName: 'ايفون', quantity: 3, unitPrice: 100, totalPrice: 300 }],
      createdBy: 'tester',
    });
    vi.mocked(incrementProductQuantity).mockClear();
    deletePurchaseInvoice(invoice.id);
    expect(incrementProductQuantity).toHaveBeenCalledWith('p-1', -3);
  });
});
