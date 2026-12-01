import { beforeEach, describe, expect, it } from 'vitest';
import { addPurchaseInvoice, deletePurchaseInvoice, getPurchaseInvoices } from '@/data/purchaseInvoicesData';
import { addSupplier } from '@/data/suppliersData';

beforeEach(() => {
  localStorage.clear();
});

describe('purchaseInvoicesData', () => {
  const supplier = (name: string) => addSupplier({ name, balance: 0 });
  it('keeps invoice numbers monotonic after deletion', () => {
    const supA = supplier('Supplier A');
    const supB = supplier('Supplier B');
    const supC = supplier('Supplier C');
    const first = addPurchaseInvoice({
      supplierName: supA.name,
      supplierId: supA.id,
      invoiceDate: '2026-03-25',
      totalAmount: 1000,
      paidAmount: 200,
      paymentMethod: 'cash',
      items: [{ id: 'item-1', productName: 'Phone', quantity: 1, unitPrice: 1000, totalPrice: 1000 }],
      notes: '',
      createdBy: 'tester',
    });

    const second = addPurchaseInvoice({
      supplierName: supB.name,
      supplierId: supB.id,
      invoiceDate: '2026-03-25',
      totalAmount: 500,
      paidAmount: 500,
      paymentMethod: 'cash',
      items: [{ id: 'item-2', productName: 'Case', quantity: 5, unitPrice: 100, totalPrice: 500 }],
      notes: '',
      createdBy: 'tester',
    });

    deletePurchaseInvoice(first.id);

    const third = addPurchaseInvoice({
      supplierName: supC.name,
      supplierId: supC.id,
      invoiceDate: '2026-03-25',
      totalAmount: 750,
      paidAmount: 0,
      paymentMethod: 'credit',
      items: [{ id: 'item-3', productName: 'Cable', quantity: 3, unitPrice: 250, totalPrice: 750 }],
      notes: '',
      createdBy: 'tester',
    });

    expect(second.invoiceNumber).toBe('PI-0002');
    expect(third.invoiceNumber).toBe('PI-0003');
    expect(getPurchaseInvoices()).toHaveLength(2);
  });

  const baseInvoice = (overrides: Record<string, unknown>) => ({
    supplierName: 'Supplier A',
    supplierId: 'sup-1',
    invoiceDate: '2026-03-25',
    totalAmount: 1000,
    paidAmount: 0,
    paymentMethod: 'credit' as const,
    items: [{ id: 'item-1', productName: 'Phone', quantity: 1, unitPrice: 1000, totalPrice: 1000 }],
    notes: '',
    createdBy: 'tester',
    ...overrides,
  });

  it('rejects an absurd invoice total (1e30 EGP)', () => {
    expect(() => addPurchaseInvoice(baseInvoice({ totalAmount: 1_000_000_000_000_000_000_000_000_000_000 }))).toThrow(/100,000,000/);
  });

  it('rejects paid amounts above the invoice total or below zero', () => {
    expect(() => addPurchaseInvoice(baseInvoice({ paidAmount: 5000 }))).toThrow();
    expect(() => addPurchaseInvoice(baseInvoice({ paidAmount: -1 }))).toThrow();
  });

  it('rejects absurd or fractional purchase quantities', () => {
    expect(() => addPurchaseInvoice(baseInvoice({
      items: [{ id: 'i', productName: 'Phone', quantity: 1_000_000_000_000_000, unitPrice: 1, totalPrice: 1_000_000_000_000_000 }],
    }))).toThrow(/الكمية/);
    expect(() => addPurchaseInvoice(baseInvoice({
      items: [{ id: 'i', productName: 'Phone', quantity: 1.5, unitPrice: 10, totalPrice: 15 }],
    }))).toThrow(/الكمية/);
  });

  it('rejects unit prices above the money limit', () => {
    expect(() => addPurchaseInvoice(baseInvoice({
      items: [{ id: 'i', productName: 'Phone', quantity: 1, unitPrice: 1_000_000_000_000_000, totalPrice: 1_000_000_000_000_000 }],
    }))).toThrow(/سعر/);
  });
});
