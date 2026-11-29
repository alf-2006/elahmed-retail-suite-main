import { beforeEach, describe, expect, it } from 'vitest';
import { summarizeReturns } from '@/domain/calculations/returnsAnalytics';
import { shiftCashMovements } from '@/data/shiftData';
import { STORAGE_KEYS } from '@/config';
import type { ReturnRecord, Sale } from '@/domain/types';

function sale(): Sale {
  return {
    id: 'sale-1',
    invoiceNumber: 'SAL-000001',
    date: '2026-11-28T10:00:00.000Z',
    items: [
      { productId: 'p1', name: 'iPhone 12', qty: 2, price: 10500, cost: 8000, lineDiscount: 0 },
      { productId: 'p2', name: 'جراب', qty: 1, price: 250, cost: 100, lineDiscount: 0 },
    ],
    subtotal: 21250,
    discount: 0,
    total: 21250,
    totalCost: 16100,
    grossProfit: 5150,
    marginPct: 24.2,
    paymentMethod: 'cash',
    employee: 'admin',
    voidedAt: null,
    voidReason: null,
    voidedBy: null,
  };
}

function returnRecord(overrides: Partial<ReturnRecord> = {}): ReturnRecord {
  return {
    id: 'ret-1',
    returnNumber: 'RET-000001',
    originalInvoiceNumber: 'SAL-000001',
    originalSaleId: 'sale-1',
    date: '2026-11-28',
    items: [{ productId: 'p1', name: 'iPhone 12', qty: 1, price: 10500, reason: 'عيب' }],
    totalRefund: 10500,
    createdAt: '2026-11-28T12:00:00.000Z',
    ...overrides,
  };
}

describe('summarizeReturns', () => {
  it('يحسب الاسترداد وتكلفته والربح المسحوب', () => {
    const impact = summarizeReturns([returnRecord()], [sale()]);
    expect(impact.count).toBe(1);
    expect(impact.refund).toBe(10500);
    expect(impact.refundedCost).toBe(8000);
    expect(impact.refundedProfit).toBe(2500);
  });

  it('يجمع عدة مرتجعات من نفس الفاتورة', () => {
    const impact = summarizeReturns(
      [returnRecord(), returnRecord({ id: 'ret-2', items: [{ productId: 'p2', name: 'جراب', qty: 1, price: 250, reason: '' }], totalRefund: 250 })],
      [sale()],
    );
    expect(impact.refund).toBe(10750);
    expect(impact.refundedCost).toBe(8100);
    expect(impact.refundedProfit).toBe(2650);
  });

  it('يستخدم السعر من البنود لو لم يُسجَّل إجمالي الاسترداد', () => {
    const impact = summarizeReturns([returnRecord({ totalRefund: 0 })], [sale()]);
    expect(impact.refund).toBe(10500);
  });

  it('لا يتجاوز تكلفة المرتجع مبلغ الاسترداد (حماية من بيانات قديمة)', () => {
    const impact = summarizeReturns([returnRecord({ totalRefund: 100 })], [sale()]);
    expect(impact.refundedCost).toBe(100);
    expect(impact.refundedProfit).toBe(0);
  });

  it('يتجاهل مرتجعات فاتورة ملغاة أو محذوفة (مبيعاتها غير محسوبة أصلًا)', () => {
    const voided = { ...sale(), voidedAt: '2026-11-28T13:00:00.000Z', status: 'deleted' as const };
    const impact = summarizeReturns([returnRecord()], [voided]);
    expect(impact.refund).toBe(0);
    expect(impact.count).toBe(0);
    const partial = summarizeReturns([returnRecord({ id: 'ret-9' })], [{ ...voided, voidedAt: null }]);
    expect(partial.count).toBe(0);
  });

  it('يعيد صفرًا بدون مرتجعات', () => {
    expect(summarizeReturns([], [sale()])).toEqual({ count: 0, refund: 0, refundedCost: 0, refundedProfit: 0 });
  });
});

describe('shiftCashMovements', () => {
  beforeEach(() => localStorage.clear());

  function tx(partial: Record<string, unknown>) {
    return {
      id: String(Math.random()),
      walletId: 'wallet_cash',
      type: 'withdrawal',
      subType: 'expense',
      amount: 100,
      reason: '',
      date: '2026-11-28T12:00:00.000Z',
      ...partial,
    };
  }

  it('يفصل المصروفات والمرتجعات وسداد الموردين والتحصيلات', () => {
    localStorage.setItem(STORAGE_KEYS.WALLET_TRANSACTIONS, JSON.stringify([
      tx({ subType: 'expense', amount: 300 }),
      tx({ subType: 'salary_payment', amount: 1000 }),
      tx({ subType: 'sale_refund', amount: 6800 }),
      tx({ subType: 'purchase_payment', amount: 400 }),
      tx({ type: 'deposit', subType: 'installment_payment', amount: 2500 }),
      tx({ type: 'deposit', subType: 'repair_deposit', amount: 200 }),
      tx({ type: 'deposit', subType: 'other_revenue', amount: 500 }),
      tx({ type: 'deposit', subType: 'expense_reversal', amount: 100 }),
      // حركة قبل بداية الوردية لا تُحتسب
      tx({ subType: 'expense', amount: 9999, date: '2026-11-27T12:00:00.000Z' }),
    ]));
    const cash = shiftCashMovements('2026-11-28T00:00:00.000Z');
    // عكس المصروف (100) بيتخصم من المصروفات ومش بيتحسب «تحصيلات نقدية»
    expect(cash.expenses).toBe(300 + 1000 - 100);
    expect(cash.refunds).toBe(6800);
    expect(cash.supplierPayments).toBe(400);
    expect(cash.cashOut).toBe(300 + 1000 - 100 + 6800 + 400);
    expect(cash.cashIn).toBe(2500 + 200 + 500);
  });
});

describe('cashShareOfSale (الجزء النقدي من الاسترداد/الإلغاء)', () => {
  it('الفاتورة النقدية تُرجع كامل المبلغ', async () => {
    const { cashShareOfSale } = await import('@/data/walletsData');
    expect(cashShareOfSale({ total: 5000, paymentMethod: 'cash' }, 5000)).toBe(5000);
  });

  it('فاتورة البطاقة لا تخصم نقدًا', async () => {
    const { cashShareOfSale } = await import('@/data/walletsData');
    expect(cashShareOfSale({ total: 5000, paymentMethod: 'card' }, 5000)).toBe(0);
  });

  it('الدفع المختلط يوزَّع بنسبة الجزء النقدي', async () => {
    const { cashShareOfSale } = await import('@/data/walletsData');
    const sale = { total: 10500, paymentMethod: 'split' as const, cashAmount: 4000, cardAmount: 6500 };
    expect(cashShareOfSale(sale, 10500)).toBe(4000);
    expect(cashShareOfSale(sale, 5250)).toBe(2000);
  });

  it('استرداد فاتورة بطاقة لا ينشئ حركة في الخزنة', async () => {
    localStorage.clear();
    const { recordSaleRefund, getTotalBalance } = await import('@/data/walletsData');
    const { recordDefaultWalletMovement } = await import('@/data/walletsData');
    await recordDefaultWalletMovement('deposit', 10000, 'رصيد', 'seed', 'manual');
    await recordSaleRefund({ id: 'card-1', invoiceNumber: 'SAL-C', total: 8000, paymentMethod: 'card' }, 8000);
    expect(await getTotalBalance()).toBe(10000);
  });
});
