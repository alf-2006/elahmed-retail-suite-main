import { describe, expect, it } from 'vitest';
import { MAX_CASH_CHANGE, maxTenderedAmount, tenderedAmountError } from '@/domain/cashChange';

describe('cash tendered limits', () => {
  it('allows the exact amount and reasonable change', () => {
    expect(tenderedAmountError(180, 180)).toBeNull();
    expect(tenderedAmountError(200, 180)).toBeNull();
    expect(tenderedAmountError(180 + MAX_CASH_CHANGE, 180)).toBeNull();
  });
  it('rejects absurd change like 999,999,999,999 on a 180 invoice', () => {
    const message = tenderedAmountError(999_999_999_999, 180);
    expect(message).toContain('الفكة أكبر');
  });
  it('computes the ceiling from the invoice total', () => {
    expect(maxTenderedAmount(180)).toBe(180 + MAX_CASH_CHANGE);
    expect(maxTenderedAmount(Number.NaN)).toBe(MAX_CASH_CHANGE);
  });
});
