import { describe, expect, it } from 'vitest';
import { isProductBlocked } from '@/domain/posStock';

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
