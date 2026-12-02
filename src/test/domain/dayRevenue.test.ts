import { beforeAll, describe, expect, it } from 'vitest';

// اختبار حدود منتصف الليل لازم يشتغل بتوقيت القاهرة مهما كان توقيت الـCI
beforeAll(() => {
  process.env.TZ = 'Africa/Cairo';
});
import { summarizeDayRevenue } from '@/domain/calculations/dayRevenue';
import type { ReturnRecord, Sale } from '@/domain/types';

const sale = (overrides: Partial<Sale>): Sale => ({
  id: 's1', invoiceNumber: 'ACC-000001', date: '2026-12-02T08:00:00.000Z',
  items: [{ productId: 'p1', name: 'شاحن', qty: 1, price: 180, cost: 90, lineDiscount: 0 }],
  subtotal: 180, discount: 0, total: 180, totalCost: 90, grossProfit: 90, marginPct: 50,
  paymentMethod: 'cash', employee: 'كاشير', status: 'active', voidedAt: null, voidReason: null, voidedBy: null,
  ...overrides,
});

describe('summarizeDayRevenue', () => {
  it('counts a sale made just after Cairo midnight in the new local day, not the UTC day', () => {
    // 2026-12-01 23:30 UTC = 2026-12-02 01:30 في القاهرة
    const late = sale({ id: 'late', date: '2026-12-01T23:30:00.000Z', total: 500 });
    const result = summarizeDayRevenue([late], [], [late], '2026-12-02');
    expect(result.invoices).toBe(1);
    expect(result.gross).toBe(500);
  });

  it('subtracts same-day refunds with cent precision, including a negative net day', () => {
    const sold = sale({ id: 's1', total: 180 });
    const refunded: ReturnRecord = {
      id: 'r1', date: '2026-12-02T09:00:00.000Z', originalSaleId: 's1', originalInvoiceNumber: 'ACC-000001',
      items: [{ productId: 'p1', name: 'شاحن', qty: 1, price: 180, cost: 90 }],
      totalRefund: 180, refundMethod: 'cash',
    } as unknown as ReturnRecord;
    const result = summarizeDayRevenue([sold], [refunded], [sold], '2026-12-02');
    expect(result.gross).toBe(180);
    expect(result.refund).toBe(180);
    expect(result.net).toBe(0);
    const big = summarizeDayRevenue([sold], [{ ...refunded, totalRefund: 300 } as unknown as ReturnRecord], [sold], '2026-12-02');
    expect(big.net).toBe(-120);

    const knownMoney = sale({ id: 'known', total: 709813.4 });
    const knownRefund: ReturnRecord = { ...refunded, id: 'known-return', originalSaleId: 'known', totalRefund: 52700.05 } as unknown as ReturnRecord;
    expect(summarizeDayRevenue([knownMoney], [knownRefund], [knownMoney], '2026-12-02').net).toBe(657113.35);
  });

  it('ignores sales and returns from other days', () => {
    const today = sale({ id: 't', total: 100 });
    const other = sale({ id: 'o', date: '2026-11-30T10:00:00.000Z', total: 900 });
    const result = summarizeDayRevenue([today, other], [], [today, other], '2026-12-02');
    expect(result.gross).toBe(100);
    expect(result.invoices).toBe(1);
  });
});
