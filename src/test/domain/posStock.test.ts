import { describe, expect, it } from 'vitest';
import { isProductBlocked, maxSellableQty } from '@/domain/posStock';

describe('isProductBlocked', () => {
  it('blocks out-of-stock products when the setting is on', () => {
    expect(isProductBlocked(0, true)).toBe(true);
  });

  it('allows out-of-stock products when the setting is off', () => {
    expect(isProductBlocked(0, false)).toBe(false);
  });

  it('never blocks products with stock', () => {
    expect(isProductBlocked(1, true)).toBe(false);
    expect(isProductBlocked(10, false)).toBe(false);
  });
});

describe('maxSellableQty', () => {
  it('caps a cart line at the available stock', () => {
    expect(maxSellableQty(3, true)).toBe(3);
    expect(maxSellableQty(3, false)).toBe(3);
  });

  it('returns zero for out-of-stock products while the guard is on', () => {
    expect(maxSellableQty(0, true)).toBe(0);
  });

  it('returns Infinity for out-of-stock products when the guard is off', () => {
    expect(maxSellableQty(0, false)).toBe(Infinity);
  });
});
