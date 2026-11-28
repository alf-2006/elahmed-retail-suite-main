import { beforeEach, describe, expect, it } from 'vitest';
import { addPurchaseInvoice, applyPayment, deletePurchaseInvoice, getPurchaseInvoices } from '@/data/purchaseInvoicesData';
import { addSupplier, getSuppliers, getSupplierTransactions } from '@/data/suppliersData';

const supplier = () => addSupplier({ name: 'مورد تجربة', phone: '01000000000', address: '', notes: '', balance: 0 });

describe('مزامنة فواتير الشراء مع رصيد المورد', () => {
  beforeEach(() => localStorage.clear());

  it('إضافة فاتورة مدفوعة جزئياً ترفع دين المورد بالمتبقي فقط', () => {
    const s = supplier();
    addPurchaseInvoice({
      supplierId: s.id, supplierName: s.name, invoiceDate: '2026-11-28', totalAmount: 3000, paidAmount: 1000,
      paymentMethod: 'cash', items: [], notes: '', createdBy: 'tester',
    });
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(2000);
  });

  it('دفعة جديدة تقلل رصيد المورد بمقدار الدفعة', () => {
    const s = supplier();
    const inv = addPurchaseInvoice({
      supplierId: s.id, supplierName: s.name, invoiceDate: '2026-11-28', totalAmount: 3000, paidAmount: 1000,
      paymentMethod: 'cash', items: [], notes: '', createdBy: 'tester',
    });
    applyPayment(inv.id, 500);
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(1500);
    expect(getPurchaseInvoices()[0].remaining).toBe(1500);
  });

  it('الدفعة لا تتجاوز المتبقي ولا تُخصم من رصيد المورد أكثر من اللازم', () => {
    const s = supplier();
    const inv = addPurchaseInvoice({
      supplierId: s.id, supplierName: s.name, invoiceDate: '2026-11-28', totalAmount: 1000, paidAmount: 0,
      paymentMethod: 'cash', items: [], notes: '', createdBy: 'tester',
    });
    applyPayment(inv.id, 5000);
    expect(getPurchaseInvoices()[0].paidAmount).toBe(1000);
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(0);
  });

  it('حذف فاتورة غير مسددة يلغي الدين المتبقي من المورد', () => {
    const s = supplier();
    const inv = addPurchaseInvoice({
      supplierId: s.id, supplierName: s.name, invoiceDate: '2026-11-28', totalAmount: 3000, paidAmount: 1000,
      paymentMethod: 'cash', items: [], notes: '', createdBy: 'tester',
    });
    deletePurchaseInvoice(inv.id);
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(0);
    expect(getSupplierTransactions(s.id).map((t) => t.type).sort()).toEqual(['payment', 'purchase', 'return']);
  });

  it('فاتورة بدون مورد لا تمس أي رصيد مورد', () => {
    const s = supplier();
    addPurchaseInvoice({
      supplierName: 'مورد يدوي', invoiceDate: '2026-11-28', totalAmount: 500, paidAmount: 0,
      paymentMethod: 'cash', items: [], notes: '', createdBy: 'tester',
    });
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(0);
    expect(getSupplierTransactions(s.id)).toHaveLength(0);
  });
});
