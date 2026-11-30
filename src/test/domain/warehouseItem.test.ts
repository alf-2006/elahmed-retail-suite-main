import { describe, expect, it } from 'vitest';
import { firstWarehouseError, validateWarehouseItem } from '@/domain/warehouseItem';

const valid = { name: 'كرتونة', category: 'تغليف', quantity: 5, costPrice: 12 };

describe('validateWarehouseItem', () => {
    it('accepts a complete item', () => {
        expect(validateWarehouseItem(valid)).toEqual({});
        expect(firstWarehouseError(validateWarehouseItem(valid))).toBeNull();
    });
    it('requires a category', () => {
        expect(validateWarehouseItem({ ...valid, category: '   ' }).category).toContain('التصنيف');
    });
    it('requires a positive integer quantity', () => {
        expect(validateWarehouseItem({ ...valid, quantity: 0 }).quantity).toBeTruthy();
        expect(validateWarehouseItem({ ...valid, quantity: -3 }).quantity).toBeTruthy();
        expect(validateWarehouseItem({ ...valid, quantity: 2.5 }).quantity).toBeTruthy();
    });
    it('rejects a negative cost price but allows zero', () => {
        expect(validateWarehouseItem({ ...valid, costPrice: -1 }).costPrice).toBeTruthy();
        expect(validateWarehouseItem({ ...valid, costPrice: 0 }).costPrice).toBeUndefined();
    });
    it('reports the first error in field order', () => {
        expect(firstWarehouseError(validateWarehouseItem({ name: '', category: '', quantity: 0, costPrice: -1 }))).toBe('اسم المنتج مطلوب');
    });
});

describe('warehouse text limits', () => {
  it('rejects a 3000-char item name', () => {
    const errors = validateWarehouseItem({ name: 'م'.repeat(3000), category: 'تجربة', quantity: 1, costPrice: 10 });
    expect(errors.name).toContain('100');
  });

  it('rejects a 500-char category', () => {
    const errors = validateWarehouseItem({ name: 'منتج', category: 'ت'.repeat(500), quantity: 1, costPrice: 10 });
    expect(errors.category).toContain('50');
  });

  it('rejects 5000-char notes', () => {
    const errors = validateWarehouseItem({ name: 'منتج', category: 'تجربة', quantity: 1, costPrice: 10, notes: 'م'.repeat(5000) });
    expect(errors.notes).toContain('1000');
  });
});
