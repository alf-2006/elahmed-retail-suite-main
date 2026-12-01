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

  it('nets expense adjustments instead of counting them as fresh cash', () => {
    const result = computeShiftCashMovements([
      { type: 'withdrawal', subType: 'expense', amount: 1000, date: at(1) },
      { type: 'deposit', subType: 'expense_adjust', amount: 400, date: at(2) },
      { type: 'withdrawal', subType: 'expense_adjust', amount: 100, date: at(3) },
    ], since);
    expect(result.expenses).toBe(700);
    expect(result.cashIn).toBe(0);
    expect(result.cashOut).toBe(700);
  });

  it('applies other revenue adjustments to collected cash', () => {
    const result = computeShiftCashMovements([
      { type: 'deposit', subType: 'other_revenue', amount: 500, date: at(1) },
      { type: 'withdrawal', subType: 'other_revenue_adjust', amount: 200, date: at(2) },
      { type: 'deposit', subType: 'other_revenue_adjust', amount: 50, date: at(3) },
    ], since);
    expect(result.cashIn).toBe(350);
  });

  it('counts transfers out of and into the cash drawer only', () => {
    const rows = [
      { type: 'transfer_out' as const, subType: 'transfer', amount: 300, date: at(1), walletId: 'cash' },
      { type: 'transfer_in' as const, subType: 'transfer', amount: 120, date: at(2), walletId: 'cash' },
      { type: 'transfer_out' as const, subType: 'transfer', amount: 999, date: at(3), walletId: 'network' },
      { type: 'transfer_in' as const, subType: 'transfer', amount: 777, date: at(4), walletId: 'network' },
    ];
    const result = computeShiftCashMovements(rows, since, { cashWalletId: 'cash' });
    expect(result.transfersOut).toBe(300);
    expect(result.transfersIn).toBe(120);
    expect(result.cashOut).toBe(300);
    expect(result.cashIn).toBe(120);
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

describe('shift cash movements — transfers & manual drawer ops', () => {
    const cash = 'wallet_cash';
    const opts = { cashWalletId: cash };
    const row = (type: string, subType: string, amount: number, walletId = cash) => ({
        type: type as 'deposit' | 'withdrawal' | 'transfer_in' | 'transfer_out',
        subType,
        amount,
        walletId,
        date: '2026-12-01T10:00:00.000Z',
    });

    it('counts a POS transfer out of the drawer as transfersOut', () => {
        const m = computeShiftCashMovements([row('withdrawal', 'transfer_out', 300)], '2026-12-01', opts);
        expect(m.transfersOut).toBe(300);
        expect(m.cashOut).toBe(300);
    });

    it('counts a POS transfer into the drawer as cashIn', () => {
        const m = computeShiftCashMovements([row('deposit', 'transfer_in', 250)], '2026-12-01', opts);
        expect(m.transfersIn).toBe(250);
        expect(m.cashIn).toBe(250);
    });

    it('counts the transfer commission paid in cash', () => {
        const m = computeShiftCashMovements([row('deposit', 'transfer_commission', 10)], '2026-12-01', opts);
        expect(m.cashIn).toBe(10);
    });

    it('counts manual withdraw/deposit on the cash wallet', () => {
        const m = computeShiftCashMovements([
            row('withdrawal', '', 500),
            row('deposit', '', 120),
        ], '2026-12-01', opts);
        expect(m.expenses).toBe(500);
        expect(m.cashIn).toBe(120);
    });

    it('ignores manual movements on other wallets', () => {
        const m = computeShiftCashMovements([row('withdrawal', '', 500, 'wallet_vodafone')], '2026-12-01', opts);
        expect(m.cashOut).toBe(0);
        expect(m.cashIn).toBe(0);
    });

    it('counts a repair price adjustment refund as a refund', () => {
        const m = computeShiftCashMovements([row('withdrawal', 'repair_adjustment', 150)], '2026-12-01', opts);
        expect(m.refunds).toBe(150);
    });
});
