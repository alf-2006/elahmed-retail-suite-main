import { describe, expect, it } from 'vitest';
import { validateMoney, validateQuantity } from '@/components/ExcelColumnMappingDialog';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from '@/domain/money';

describe('Excel import amount validation', () => {
  it('accepts valid quantities', () => {
    expect(validateQuantity(0)).toBeNull();
    expect(validateQuantity('25')).toBeNull();
    expect(validateQuantity(MAX_ITEM_QUANTITY)).toBeNull();
  });

  it('rejects negative, fractional and oversized quantities', () => {
    expect(validateQuantity(-5)).not.toBeNull();
    expect(validateQuantity(2.5)).not.toBeNull();
    expect(validateQuantity(1_000_000_000_000)).not.toBeNull();
    expect(validateQuantity('abc')).not.toBeNull();
  });

  it('accepts valid money amounts', () => {
    expect(validateMoney(0)).toBeNull();
    expect(validateMoney('1500.50')).toBeNull();
    expect(validateMoney(MAX_MONEY_AMOUNT)).toBeNull();
  });

  it('rejects negative, non-numeric and oversized money amounts', () => {
    expect(validateMoney(-1)).not.toBeNull();
    expect(validateMoney(1_000_000_000_000_000)).not.toBeNull();
    expect(validateMoney(Number.NaN)).not.toBeNull();
    expect(validateMoney('xyz')).not.toBeNull();
  });
});
