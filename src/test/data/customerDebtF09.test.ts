import { beforeEach, describe, expect, it, vi } from 'vitest';
import { processSale } from '@/services/saleService';
import { addCustomerDebt, addCustomerDebtPayment, getCustomerDebts } from '@/data/customerDebtData';
import { getTransactions, recordSalePayment } from '@/data/walletsData';
import { seedOrdinaryTrial } from '@/test/licenseFixture';
import type { CartItem } from '@/domain/types';

const cart: CartItem[] = [{
  product: {
    id: 'f09-product', name: 'هاتف F09', model: 'F09', barcode: 'F09', category: 'mobiles', source: 'mobile',
    supplier: 'fixture', costPrice: 1000, sellingPrice: 1500, quantity: 3, minimumMarginPct: 0,
    createdAt: '2026-12-05', updatedAt: '2026-12-05', deletedAt: null,
  },
  qty: 1,
  lineDiscount: 0,
}];

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  seedOrdinaryTrial();
  localStorage.setItem('gx_invoice_counter_sales', '20');
});

describe('F-09 customer credit sale', () => {
  it('rejects credit without a registered customer before invoice/FIFO writes', () => {
    const before = Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => {
      const key = localStorage.key(i)!;
      return [key, localStorage.getItem(key)];
    }));
    expect(() => processSale(cart, 0, 'credit', 'u1', 'Cashier')).toThrow('اختَر عميلاً مسجلاً');
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('20');
    expect(getCustomerDebts()).toHaveLength(0);
    expect(Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => {
      const key = localStorage.key(i)!;
      return [key, localStorage.getItem(key)];
    }))).toEqual(before);
  });

  it('persists a reviewable debt, supports reload/payment, and never posts cash', async () => {
    const result = processSale(cart, 0, 'credit', 'u1', 'Cashier', 'cust-1', 'عميل اختبار');
    const debt = addCustomerDebt({
      saleId: result.sale.id,
      invoiceNumber: result.sale.invoiceNumber,
      customerId: 'cust-1',
      customerName: 'عميل اختبار',
      amount: result.sale.total,
    });
    await recordSalePayment(result.sale);

    expect(debt).toMatchObject({ saleId: result.sale.id, customerId: 'cust-1', originalAmount: 1500, remaining: 1500, status: 'open' });
    expect(await getTransactions()).toHaveLength(0);
    expect(getCustomerDebts()[0].remaining).toBe(1500);

    const paid = addCustomerDebtPayment(debt.id, 500, 'دفعة أولى');
    expect(paid.paidAmount).toBe(500);
    expect(paid.remaining).toBe(1000);
    expect(paid.payments).toHaveLength(1);
    expect(getCustomerDebts()[0].remaining).toBe(1000);
  });
});
