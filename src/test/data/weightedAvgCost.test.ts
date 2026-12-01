import { beforeEach, describe, expect, it } from 'vitest';
import { addBatch, getWeightedAvgCost, invalidateBatchesCache } from '@/data/batchesData';

const batch = (overrides: Record<string, unknown>) => ({
  productId: 'p1',
  productName: 'منتج',
  batchNumber: 'B1',
  quantity: 1,
  remainingQty: 1,
  costPrice: 0,
  sellingPrice: 0,
  supplier: '',
  type: 'purchase',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...overrides,
});

describe('getWeightedAvgCost', () => {
  beforeEach(() => {
    localStorage.clear();
    invalidateBatchesCache();
  });

  it('keeps piasters instead of rounding the average to whole pounds', () => {
    addBatch(batch({ batchNumber: 'B1', quantity: 10, remainingQty: 10, costPrice: 10.5 }) as never);
    addBatch(batch({ batchNumber: 'B2', quantity: 10, remainingQty: 10, costPrice: 11.5 }) as never);
    expect(getWeightedAvgCost('p1')).toBe(11);
  });

  it('returns a two-decimal weighted average', () => {
    addBatch(batch({ batchNumber: 'B1', quantity: 3, remainingQty: 3, costPrice: 10 }) as never);
    addBatch(batch({ batchNumber: 'B2', quantity: 1, remainingQty: 1, costPrice: 11 }) as never);
    // (30 + 11) / 4 = 10.25
    expect(getWeightedAvgCost('p1')).toBe(10.25);
  });

  it('returns zero when no stock remains', () => {
    expect(getWeightedAvgCost('missing')).toBe(0);
  });
});
