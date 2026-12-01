import { describe, expect, it } from 'vitest';
import { summarizeReturns } from '@/domain/calculations/returnsAnalytics';
import { filterActiveSales, summarizeSales } from '@/domain/calculations/salesAnalytics';
import type { ReturnRecord, Sale } from '@/domain/types';

const sale = (overrides: Partial<Sale>): Sale => ({
  id: 's1', invoiceNumber: 'INV-1', date: '2026-11-10', total: 1000, grossProfit: 300,
  items: [{ productId: 'p1', name: 'Phone', qty: 1, price: 1000, cost: 700 }],
  paymentMethod: 'cash', status: 'completed', ...overrides,
} as Sale);

describe('returns impact on report charts', () => {
  it('excludes fully returned (deleted) sales from revenue and profit', () => {
    const sales = [sale({ status: 'deleted' }), sale({ id: 's2', invoiceNumber: 'INV-2' })];
    const active = filterActiveSales(sales);
    expect(summarizeSales(active).totalRevenue).toBe(1000);
    expect(summarizeSales(active).totalProfit).toBe(300);
  });

  it('subtracts the refunded profit so a returned item does not inflate profit', () => {
    const returns = [{
      id: 'r1', originalSaleId: 's1', originalInvoiceNumber: 'INV-1', date: '2026-11-11',
      totalRefund: 1000, items: [{ productId: 'p1', qty: 1, price: 1000 }],
    }] as unknown as ReturnRecord[];
    const impact = summarizeReturns(returns, [sale({})]);
    expect(impact.refund).toBe(1000);
    expect(impact.refundedCost).toBe(700);
    expect(impact.refundedProfit).toBe(300);
    const chartRevenue = Math.max(0, summarizeSales([sale({})]).totalRevenue - impact.refund);
    const chartProfit = Math.max(0, summarizeSales([sale({})]).totalProfit - impact.refundedProfit);
    expect(chartRevenue).toBe(0);
    expect(chartProfit).toBe(0);
  });

  it('does not double-count a return whose sale is already excluded', () => {
    const impact = summarizeReturns([{
      id: 'r1', originalSaleId: 's1', originalInvoiceNumber: 'INV-1', date: '2026-11-11',
      totalRefund: 1000, items: [{ productId: 'p1', qty: 1, price: 1000 }],
    }] as unknown as ReturnRecord[], [sale({ status: 'deleted' })]);
    expect(impact.count).toBe(0);
    expect(impact.refund).toBe(0);
  });
});
