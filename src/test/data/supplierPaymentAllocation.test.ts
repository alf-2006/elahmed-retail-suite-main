import { beforeEach, describe, expect, it } from 'vitest';
import { allocateSupplierPayment } from '@/domain/supplierPaymentAllocation';
import { addPurchaseInvoice, getPurchaseInvoices, recordSupplierPayment } from '@/data/purchaseInvoicesData';
import { addSupplier, getSupplierTransactions, getSuppliers } from '@/data/suppliersData';

const inv = (id: string, createdAt: string, remaining: number) => ({ id, invoiceNumber: id, createdAt, remaining });

describe('allocateSupplierPayment', () => {
  it('distributes oldest invoice first and keeps leftovers unallocated', () => {
    const plan = allocateSupplierPayment(
      [inv('PI-0002', '2026-11-02T10:00:00.000Z', 500), inv('PI-0001', '2026-11-01T10:00:00.000Z', 700)],
      1000,
    );
    expect(plan.allocations).toEqual([
      { invoiceId: 'PI-0001', invoiceNumber: 'PI-0001', amount: 700 },
      { invoiceId: 'PI-0002', invoiceNumber: 'PI-0002', amount: 300 },
    ]);
    expect(plan.unallocated).toBe(0);
  });

  it('never pays an invoice more than its remaining and reports the opening-balance part', () => {
    const plan = allocateSupplierPayment([inv('PI-0001', '2026-11-01T10:00:00.000Z', 200)], 500);
    expect(plan.allocations).toEqual([{ invoiceId: 'PI-0001', invoiceNumber: 'PI-0001', amount: 200 }]);
    expect(plan.unallocated).toBe(300);
  });

  it('ignores paid invoices and invalid amounts', () => {
    const plan = allocateSupplierPayment([inv('PI-0001', '2026-11-01T10:00:00.000Z', 0)], 100);
    expect(plan.allocations).toEqual([]);
    expect(plan.unallocated).toBe(100);
    expect(allocateSupplierPayment([], -5).unallocated).toBe(0);
  });
});

const makeInvoice = (supplierId: string, supplierName: string, total: number) => addPurchaseInvoice({
  supplierId,
  supplierName,
  invoiceDate: '2026-11-28',
  totalAmount: total,
  paidAmount: 0,
  paymentMethod: 'credit',
  items: [],
  notes: '',
  createdBy: 'tester',
});

describe('recordSupplierPayment', () => {
  beforeEach(() => localStorage.clear());

  it('reduces the remaining of unpaid invoices so a second payment cannot be duplicated', () => {
    const s = addSupplier({ name: 'مورد', balance: 0 });
    const first = makeInvoice(s.id, s.name, 1000);
    const second = makeInvoice(s.id, s.name, 500);
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(1500);

    const result = recordSupplierPayment({ supplierId: s.id, supplierName: s.name, amount: 1200, createdBy: 'tester' });
    expect(result.allocatedToInvoices).toBe(1200);
    expect(result.openingBalancePaid).toBe(0);
    expect(result.allocations).toHaveLength(2);

    const invoices = getPurchaseInvoices();
    const afterFirst = invoices.find((i) => i.id === first.id)!;
    const afterSecond = invoices.find((i) => i.id === second.id)!;
    expect(afterFirst.remaining).toBe(0);
    expect(afterFirst.status).toBe('paid');
    expect(afterSecond.remaining).toBe(300);
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(300);
  });

  it('records the part without an invoice as an opening-balance payment', () => {
    const s = addSupplier({ name: 'مورد قديم', balance: 400 });
    const result = recordSupplierPayment({ supplierId: s.id, supplierName: s.name, amount: 150, createdBy: 'tester' });
    expect(result.allocatedToInvoices).toBe(0);
    expect(result.openingBalancePaid).toBe(150);
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(250);
    expect(getSupplierTransactions(s.id)).toHaveLength(1);
    expect(getSupplierTransactions(s.id)[0]).toMatchObject({ type: 'payment', amount: 150 });
  });

  it('refuses an amount above the outstanding balance', () => {
    const s = addSupplier({ name: 'مورد', balance: 0 });
    makeInvoice(s.id, s.name, 100);
    expect(() => recordSupplierPayment({ supplierId: s.id, supplierName: s.name, amount: 150, createdBy: 'tester' }))
      .toThrow(/أكبر من المستحق/);
    expect(getPurchaseInvoices()[0].remaining).toBe(100);
  });
});
