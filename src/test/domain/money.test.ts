import { describe, expect, it } from 'vitest';
import { MAX_MONEY_AMOUNT, isValidMoneyAmount, moneyAmountError } from '../../domain/money';

describe('money amount limits', () => {
  it('accepts normal positive amounts', () => {
    expect(isValidMoneyAmount(60)).toBe(true);
    expect(isValidMoneyAmount(MAX_MONEY_AMOUNT)).toBe(true);
    expect(moneyAmountError(1500)).toBeNull();
  });

  it('rejects zero, negative and non-finite values', () => {
    expect(moneyAmountError(0)).toBe('أدخل مبلغاً أكبر من صفر');
    expect(moneyAmountError(-100)).toBe('أدخل مبلغاً أكبر من صفر');
    expect(moneyAmountError(Number.NaN)).toBe('أدخل مبلغاً أكبر من صفر');
    expect(moneyAmountError(Number.POSITIVE_INFINITY)).toBe('أدخل مبلغاً أكبر من صفر');
  });

  it('rejects absurd amounts above the upper bound', () => {
    expect(isValidMoneyAmount(MAX_MONEY_AMOUNT + 1)).toBe(false);
    expect(isValidMoneyAmount(1_000_000_000_000_000)).toBe(false);
    expect(moneyAmountError(1_000_000_000_000_000)).toBe(
      `الحد الأقصى للمبلغ ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م`,
    );
  });
});
