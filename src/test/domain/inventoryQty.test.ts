import { describe, expect, it } from 'vitest';
import { inventoryValue, stockQty, totalStockQty } from '@/domain/inventoryQty';

describe('stockQty', () => {
  it('keeps real quantities and treats sold-out items as zero', () => {
    expect(stockQty({ quantity: 3 })).toBe(3);
    expect(stockQty({ quantity: 0 })).toBe(0);
    expect(stockQty({ quantity: null })).toBe(0);
    expect(stockQty({})).toBe(0);
  });
});

describe('totalStockQty', () => {
  it('does not turn sold-out items into one unit each', () => {
    const items = [{ quantity: 0 }, { quantity: 0 }, { quantity: 2 }];
    expect(totalStockQty(items)).toBe(2);
  });
});

describe('inventoryValue', () => {
  it('values only the units actually in stock', () => {
    const items = [{ quantity: 0 }, { quantity: 2 }];
    expect(inventoryValue(items, () => 1000)).toBe(2000);
  });

  it('ignores missing or negative costs', () => {
    expect(inventoryValue([{ quantity: 2 }], () => NaN)).toBe(0);
    expect(inventoryValue([{ quantity: 2 }], () => -5)).toBe(-10);
  });
});
