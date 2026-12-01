import { beforeEach, describe, expect, it } from 'vitest';
import {
    addPurchaseInvoice, applyPayment, consumePurchaseWalletWarnings, getPurchaseInvoices,
} from '@/data/purchaseInvoicesData';
import { addSupplier, getSuppliers } from '@/data/suppliersData';

const invoice = (overrides: Record<string, unknown> = {}) => ({
    supplierName: 'مورد غير مسجل',
    invoiceDate: '2026-11-28',
    totalAmount: 1000,
    paidAmount: 0,
    paymentMethod: 'cash' as const,
    items: [],
    notes: '',
    createdBy: 'tester',
    ...overrides,
});

describe('حماية دفعة فاتورة الشراء من مورد غير مسجل', () => {
    beforeEach(() => {
        localStorage.clear();
        consumePurchaseWalletWarnings();
    });

    it('يرفض فاتورة عليها دفعة نقدية لمورد غير مسجل قبل حفظها', () => {
        expect(() => addPurchaseInvoice(invoice({ paidAmount: 500 }))).toThrow(/غير مسجل/);
        expect(getPurchaseInvoices()).toHaveLength(0);
    });

    it('يقبل فاتورة آجلة (بدون دفعة) لمورد نصي غير مسجل', () => {
        const saved = addPurchaseInvoice(invoice({ paidAmount: 0, paymentMethod: 'credit' }));
        expect(saved.paidAmount).toBe(0);
        expect(getPurchaseInvoices()).toHaveLength(1);
    });

    it('يقبل الدفعة لو المورد مسجل', () => {
        const supplier = addSupplier({ name: 'مورد مسجل', balance: 0 });
        const saved = addPurchaseInvoice(invoice({ supplierId: supplier.id, supplierName: supplier.name, paidAmount: 500 }));
        expect(saved.paidAmount).toBe(500);
        expect(getSuppliers().find((s) => s.id === supplier.id)?.balance).toBe(500);
    });

    it('يرفض سداد دفعة على فاتورة قديمة موردها مش مسجل ولا يغيّر المدفوع', () => {
        const saved = addPurchaseInvoice(invoice({ paidAmount: 0, paymentMethod: 'credit' }));
        expect(() => applyPayment(saved.id, 200)).toThrow(/غير مسجل/);
        expect(getPurchaseInvoices().find((row) => row.id === saved.id)?.paidAmount).toBe(0);
    });

    it('طابور تحذيرات الخزنة بيبدأ فاضي وبيتفضّى بعد القراءة', () => {
        expect(consumePurchaseWalletWarnings()).toEqual([]);
    });
});
