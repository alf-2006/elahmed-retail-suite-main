import { describe, expect, it } from 'vitest';
import { makeInventoryValuer } from '@/domain/calculations/inventoryValuation';

const value = makeInventoryValuer([
  { productId: 'mixed', remainingQty: 2, costPrice: 100 },
  { productId: 'mixed', remainingQty: 1, costPrice: 200 },
  { productId: 'free', remainingQty: 5, costPrice: 0 },
  { productId: 'spent', remainingQty: 0, costPrice: 999 },
]);

describe('report inventory valuation', () => {
  it('uses remaining batch amounts before any display average is rounded', () => {
    expect(value('mixed', 3, 999)).toBe(400);
    expect(value('mixed', 3, 999) + value('other', 2, 50)).toBe(500);
  });
  it('distinguishes a real zero cost from no available batches', () => {
    expect(value('free', 5, 888)).toBe(0);
    expect(value('spent', 5, 10.01)).toBe(50.05);
    expect(value('free', 0, 888)).toBe(0);
  });
  it('uses actual on-hand quantity at the unrounded weighted cost when quantities differ', () => {
    expect(value('mixed', 2, 999)).toBe(266.67);
    expect(value('mixed', -1, 999)).toBe(0);
  });
});
