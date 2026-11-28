import { describe, expect, it } from 'vitest';
import { dedupeProductsById } from '@/repositories/productRepository';
import type { Product } from '@/domain/types';

const makeProduct = (id: string, name: string): Product => ({
  id,
  name,
  model: '',
  supplier: '',
  category: 'إكسسوارات أجهزة',
  categoryId: 'device_acc',
  source: 'device_acc',
  costPrice: 50,
  sellingPrice: 90,
  minimumMarginPct: 0,
  quantity: 10,
  barcode: '',
  condition: 'new',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  deletedAt: null,
});

describe('dedupeProductsById', () => {
  it('removes repeated ids coming from the legacy and sub-inventory readers', () => {
    const legacy = makeProduct('f08758b5', 'كيبل HDMI');
    const subInventory = makeProduct('f08758b5', 'كيبل HDMI');
    const result = dedupeProductsById([legacy, makeProduct('other', 'جراب'), subInventory]);

    expect(result).toHaveLength(2);
    expect(result.map((item) => item.id)).toEqual(['f08758b5', 'other']);
    expect(result[0]).toBe(legacy);
  });

  it('keeps the original order and ignores rows without id', () => {
    const a = makeProduct('a', 'A');
    const b = makeProduct('b', 'B');
    expect(dedupeProductsById([b, { ...a, id: '' }, a, b]).map((item) => item.id)).toEqual(['b', 'a']);
  });
});
