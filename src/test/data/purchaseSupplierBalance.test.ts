import { beforeEach, describe, expect, it } from 'vitest';
import { addPurchaseInvoice, applyPayment, deletePurchaseInvoice, getPurchaseInvoices, updatePurchaseInvoice } from '@/data/purchaseInvoicesData';
import { addSupplier, getSuppliers, getSupplierTransactions } from '@/data/suppliersData';

const supplier = () => addSupplier({ name: 'مورد تجربة', phone: '01000000000', address: '', notes: '', balance: 0 });

describe('مزامنة فواتير الشراء مع رصيد المورد', () => {
  beforeEach(() => {
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
  });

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

  it('الدفعة الأكبر من المتبقي أو غير الصالحة تُرفض ولا تغيّر شيئًا', () => {
    const s = supplier();
    const inv = addPurchaseInvoice({
      supplierId: s.id, supplierName: s.name, invoiceDate: '2026-11-28', totalAmount: 1000, paidAmount: 0,
      paymentMethod: 'cash', items: [], notes: '', createdBy: 'tester',
    });
    expect(() => applyPayment(inv.id, 5000)).toThrow();
    expect(() => applyPayment(inv.id, 0)).toThrow();
    expect(() => applyPayment(inv.id, -100)).toThrow();
    expect(getPurchaseInvoices()[0].paidAmount).toBe(0);
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(1000);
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

  it('تعديل إجمالي فاتورة يحرّك رصيد المورد بالفرق فقط', () => {
    const s = supplier();
    const inv = addPurchaseInvoice({
      supplierId: s.id, supplierName: s.name, invoiceDate: '2026-11-28', totalAmount: 1000, paidAmount: 0,
      paymentMethod: 'cash', items: [], notes: '', createdBy: 'tester',
    });
    updatePurchaseInvoice(inv.id, { totalAmount: 1200 });
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(1200);
    updatePurchaseInvoice(inv.id, { totalAmount: 900 });
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(900);
  });

  it('فاتورة باسم مورد مسجل بدون معرّف تربط الدين بالمورد بالاسم', () => {
    expect(getSuppliers()).toHaveLength(0);
    const s = supplier();
    addPurchaseInvoice({
      supplierName: s.name, invoiceDate: '2026-11-28', totalAmount: 700, paidAmount: 0,
      paymentMethod: 'cash', items: [], notes: '', createdBy: 'tester',
    });
    expect(getSuppliers().find((x) => x.id === s.id)?.balance).toBe(700);
  });
});
