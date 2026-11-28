import { beforeEach, describe, expect, it } from 'vitest';
import { shiftCashExpenses } from '@/data/shiftData';
import { STORAGE_KEYS } from '@/config';

const tx = (over: Record<string, unknown>) => ({
  id: Math.random().toString(36),
  walletId: 'w1',
  type: 'withdrawal',
  amount: 100,
  reason: 'test',
  date: new Date().toISOString(),
  ...over,
});

describe('shiftCashExpenses', () => {
  beforeEach(() => localStorage.clear());

  it('subtracts cash expenses, salaries and advances paid after the last closing', () => {
    const since = new Date(Date.now() - 60_000).toISOString();
    localStorage.setItem(
      STORAGE_KEYS.WALLET_TRANSACTIONS,
      JSON.stringify([
        tx({ subType: 'expense', amount: 300 }),
        tx({ subType: 'salary_payment', amount: 7000 }),
        tx({ subType: 'employee_advance', amount: 500 }),
        tx({ subType: 'sale_cash', type: 'deposit', amount: 9000 }),
        tx({ subType: 'expense', amount: 999, date: new Date(Date.now() - 120_000).toISOString() }),
      ]),
    );
    expect(shiftCashExpenses(since)).toBe(7800);
  });

  it('adds back reversed expenses', () => {
    const since = new Date(Date.now() - 60_000).toISOString();
    localStorage.setItem(
      STORAGE_KEYS.WALLET_TRANSACTIONS,
      JSON.stringify([
        tx({ subType: 'expense', amount: 300 }),
        tx({ subType: 'expense_reversal', type: 'deposit', amount: 300 }),
      ]),
    );
    expect(shiftCashExpenses(since)).toBe(0);
  });

  it('returns 0 when storage is empty or corrupted', () => {
    expect(shiftCashExpenses('2000-01-01')).toBe(0);
    localStorage.setItem(STORAGE_KEYS.WALLET_TRANSACTIONS, '{bad json');
    expect(shiftCashExpenses('2000-01-01')).toBe(0);
  });
});
