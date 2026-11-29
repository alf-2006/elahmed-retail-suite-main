import { describe, expect, it } from 'vitest';
import { balanceAmountError, MAX_MONEY_AMOUNT } from '@/domain/money';

describe('balanceAmountError (partner / supplier balances)', () => {
  it('accepts positive and negative balances inside the limit', () => {
    expect(balanceAmountError(0)).toBeNull();
    expect(balanceAmountError(5000)).toBeNull();
    expect(balanceAmountError(-2500)).toBeNull();
    expect(balanceAmountError(MAX_MONEY_AMOUNT)).toBeNull();
    expect(balanceAmountError(-MAX_MONEY_AMOUNT)).toBeNull();
  });

  it('rejects absurd balances in both directions', () => {
    expect(balanceAmountError(1e15)).toContain('الحد الأقصى للرصيد');
    expect(balanceAmountError(-1e15)).toContain('الحد الأقصى للرصيد');
    expect(balanceAmountError(MAX_MONEY_AMOUNT + 1)).toContain('الحد الأقصى للرصيد');
  });

  it('rejects NaN and Infinity', () => {
    expect(balanceAmountError(Number.NaN)).toBe('أدخل رصيداً صحيحاً');
    expect(balanceAmountError(Number.POSITIVE_INFINITY)).toBe('أدخل رصيداً صحيحاً');
    expect(balanceAmountError(Number.NEGATIVE_INFINITY)).toBe('أدخل رصيداً صحيحاً');
  });
});
