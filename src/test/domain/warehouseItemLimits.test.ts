import { beforeEach, describe, expect, it } from 'vitest';
import { firstWarehouseError, validateWarehouseItem } from '@/domain/warehouseItem';
import { addWarehouseItem, getWarehouseCapital, getWarehouseItems, updateWarehouseItem } from '@/data/warehouseData';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from '@/domain/money';

const valid = { name: 'كرتونة', category: 'تغليف', quantity: 5, costPrice: 12 };

beforeEach(() => {
  localStorage.clear();
});

describe('warehouse item amount limits', () => {
  it('rejects absurd quantities and cost prices', () => {
    expect(validateWarehouseItem({ ...valid, quantity: 1e12 }).quantity).toMatch(/الحد الأقصى للكمية/);
    expect(validateWarehouseItem({ ...valid, quantity: MAX_ITEM_QUANTITY + 1 }).quantity).toBeTruthy();
    expect(validateWarehouseItem({ ...valid, quantity: MAX_ITEM_QUANTITY }).quantity).toBeUndefined();
    expect(validateWarehouseItem({ ...valid, costPrice: 1e15 }).costPrice).toMatch(/الحد الأقصى لسعر التكلفة/);
    expect(validateWarehouseItem({ ...valid, quantity: 1, costPrice: MAX_MONEY_AMOUNT }).costPrice).toBeUndefined();
  });

  it('rejects a line value above the money limit', () => {
    const errors = validateWarehouseItem({ ...valid, quantity: 1000, costPrice: 1_000_000 });
    expect(firstWarehouseError(errors)).toMatch(/تتجاوز/);
  });

  it('throws from addWarehouseItem for absurd values', () => {
    expect(() => addWarehouseItem({
      name: 'عنصر ضخم', category: 'ضخم', quantity: 1e12, costPrice: 1e15, notes: '', addedBy: 'tester',
    })).toThrow(/الحد الأقصى/);
    expect(getWarehouseItems()).toHaveLength(0);
  });

  it('throws from updateWarehouseItem when the new values are out of range', () => {
    const item = addWarehouseItem({ name: 'عنصر', category: 'عام', quantity: 2, costPrice: 100, notes: '', addedBy: 'tester' });
    expect(() => updateWarehouseItem(item.id, { quantity: 1e12 })).toThrow(/الحد الأقصى للكمية/);
    updateWarehouseItem(item.id, { quantity: 4 });
    expect(getWarehouseItems().find((entry) => entry.id === item.id)?.quantity).toBe(4);
  });

  it('keeps the warehouse capital within a sane range', () => {
    addWarehouseItem({ name: 'عنصر', category: 'عام', quantity: 10, costPrice: 50, notes: '', addedBy: 'tester' });
    const expected = getWarehouseItems().reduce((sum, item) => sum + item.quantity * item.costPrice, 0);
    expect(getWarehouseCapital()).toBe(expected);
    expect(expected).toBeLessThan(MAX_MONEY_AMOUNT * 10);
  });
});
