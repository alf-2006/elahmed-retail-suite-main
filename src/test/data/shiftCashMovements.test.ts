import { describe, expect, it } from 'vitest';
import { computeShiftCashMovements } from '@/data/shiftData';

const since = '2026-11-29T12:00:00.000Z';
const at = (minutes: number) => new Date(Date.parse(since) + minutes * 60_000).toISOString();

describe('computeShiftCashMovements', () => {
  it('counts expenses, refunds and supplier payments as cash out', () => {
    const result = computeShiftCashMovements([
      { type: 'withdrawal', subType: 'expense', amount: 300, date: at(1) },
      { type: 'withdrawal', subType: 'sale_refund', amount: 6800, date: at(2) },
      { type: 'withdrawal', subType: 'purchase_payment', amount: 500, date: at(3) },
    ], since);
    expect(result.expenses).toBe(300);
    expect(result.refunds).toBe(6800);
    expect(result.supplierPayments).toBe(500);
    expect(result.cashOut).toBe(7600);
  });

  it('nets an expense reversal against expenses instead of reporting it as cash in', () => {
    const result = computeShiftCashMovements([
      { type: 'withdrawal', subType: 'expense', amount: 1_000_000_000_000_000, date: at(1) },
      { type: 'deposit', subType: 'expense_reversal', amount: 1_000_000_000_000_000, date: at(2) },
      { type: 'withdrawal', subType: 'sale_refund', amount: 6920, date: at(3) },
    ], since);
    expect(result.expenses).toBe(0);
    expect(result.cashIn).toBe(0);
    expect(result.cashOut).toBe(6920);
  });

  it('nets supplier payment reversals, revenue reversals and deleted repair/installment tickets', () => {
    const result = computeShiftCashMovements([
      { type: 'withdrawal', subType: 'purchase_payment', amount: 600, date: at(1) },
      { type: 'deposit', subType: 'purchase_payment_reversal', amount: 600, date: at(2) },
      { type: 'deposit', subType: 'other_revenue', amount: 300, date: at(3) },
      { type: 'withdrawal', subType: 'other_revenue_reversal', amount: 300, date: at(4) },
      { type: 'deposit', subType: 'repair_payment', amount: 900, date: at(5) },
      { type: 'withdrawal', subType: 'repair_ticket_deleted', amount: 900, date: at(6) },
      { type: 'deposit', subType: 'installment_payment', amount: 12500, date: at(7) },
      { type: 'withdrawal', subType: 'installment_contract_deleted', amount: 12500, date: at(8) },
    ], since);
    expect(result.supplierPayments).toBe(0);
    expect(result.cashIn).toBe(0);
    expect(result.cashOut).toBe(0);
  });

  it('counts installment down payments as cash collected', () => {
    const result = computeShiftCashMovements([
      { type: 'deposit', subType: 'installment_down_payment', amount: 5000, date: at(1) },
      { type: 'deposit', subType: 'installment_payment', amount: 2500, date: at(2) },
    ], since);
    expect(result.cashIn).toBe(7500);
  });

  it('ignores movements before the last closing and unrelated wallet types', () => {
    const result = computeShiftCashMovements([
      { type: 'withdrawal', subType: 'expense', amount: 999, date: '2026-11-28T10:00:00.000Z' },
      { type: 'deposit', subType: 'sale_cash', amount: 999, date: at(1) },
      { type: 'transfer_out', subType: 'transfer', amount: 999, date: at(2) },
    ], since);
    expect(result.cashOut).toBe(0);
    expect(result.cashIn).toBe(0);
  });
});
