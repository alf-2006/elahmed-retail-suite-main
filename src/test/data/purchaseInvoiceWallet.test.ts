import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { addPurchaseInvoice, applyPayment, getPurchaseInvoices } from '@/data/purchaseInvoicesData';
import { getTransactions, getWallets } from '@/data/walletsData';
import { addSupplier } from '@/data/suppliersData';

const waitForLedger = () => new Promise((resolve) => setTimeout(resolve, 50));

const invoiceData = (overrides: Record<string, unknown> = {}) => {
  const supplier = addSupplier({ name: 'مورد تجربة', balance: 0 });
  return {
  supplierId: supplier.id,
  supplierName: supplier.name,
  invoiceDate: '2026-11-28',
  totalAmount: 3000,
  paidAmount: 0,
  paymentMethod: 'cash' as const,
  items: [],
  notes: '',
  createdBy: 'tester',
  ...overrides,
  };
};

describe('دفعات فواتير الشراء تخصم من الصندوق', () => {
  beforeEach(() => localStorage.clear());

  it('دفعة أولى نقدية تُسجل سحب من الخزنة الافتراضية', async () => {
    const inv = addPurchaseInvoice(invoiceData({ paidAmount: 1000 }));
    await waitForLedger();
    const tx = getTransactions ? await getTransactions() : [];
    expect(tx).toHaveLength(1);
    expect(tx[0]).toMatchObject({
      type: 'withdrawal', subType: 'purchase_payment', amount: 1000, reference: inv.id,
    });
    const wallets = await getWallets();
    expect(wallets.find((w) => w.isDefault)?.balance).toBe(-1000);
  });

  it('دفعة لاحقة تُخصم بالمبلغ الجديد فقط', async () => {
    const inv = addPurchaseInvoice(invoiceData({ paidAmount: 1000 }));
    await waitForLedger();
    applyPayment(inv.id, 500);
    await waitForLedger();
    const tx = await getTransactions();
    expect(tx.map((t) => t.amount)).toEqual([1000, 500]);
    expect((await getWallets()).find((w) => w.isDefault)?.balance).toBe(-1500);
    expect(getPurchaseInvoices()[0].remaining).toBe(1500);
  });

  it('الدفع غير النقدي (آجل/بطاقة) لا يمس الصندوق', async () => {
    addPurchaseInvoice(invoiceData({ paidAmount: 1000, paymentMethod: 'credit' }));
    await waitForLedger();
    expect(await getTransactions()).toHaveLength(0);
  });

  it('صفحة فواتير الشراء لا ترحّل الدفعة على الخزنة مرة تانية (خصم مزدوج)', () => {
    const pageSource = readFileSync('src/pages/PurchaseInvoicesPage.tsx', 'utf8');
    expect(pageSource).not.toContain('recordDefaultWalletMovement');
  });
});
