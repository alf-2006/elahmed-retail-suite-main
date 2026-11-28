import { describe, expect, it } from 'vitest';
import { isFullReturn } from '@/domain/returns';

const sale = {
  id: 'sale-1',
  items: [
    { productId: 'p1', qty: 2 },
    { productId: 'p2', qty: 1 },
  ],
} as never;

describe('isFullReturn', () => {
  it('is true when the current return covers every remaining unit', () => {
    expect(isFullReturn(sale, new Map([['p1', 1]]), [
      { productId: 'p1', qty: 1 },
      { productId: 'p2', qty: 1 },
    ])).toBe(true);
  });

  it('is false when a unit is still not returned', () => {
    expect(isFullReturn(sale, new Map(), [
      { productId: 'p1', qty: 1 },
      { productId: 'p2', qty: 1 },
    ])).toBe(false);
  });

  it('is false for a partial return of one line', () => {
    expect(isFullReturn(sale, new Map(), [{ productId: 'p2', qty: 1 }])).toBe(false);
  });
});
