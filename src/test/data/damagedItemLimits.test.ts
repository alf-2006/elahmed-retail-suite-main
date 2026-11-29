import { beforeEach, describe, expect, it } from 'vitest';
import { addDamagedItem, damagedItemError, getDamagedItems, updateDamagedItem } from '@/data/damagedData';
import { MAX_ITEM_QUANTITY } from '@/domain/money';

const base = {
  date: '2026-11-29',
  productName: 'كابل',
  quantity: 2,
  costPrice: 50,
  totalLoss: 100,
  reason: 'قطع',
  category: 'cable' as const,
  addedBy: 'tester',
};

beforeEach(() => {
  localStorage.clear();
});

describe('damaged item limits', () => {
  it('rejects absurd quantities, prices and total loss', () => {
    expect(damagedItemError({ quantity: 1e12, costPrice: 1 })).toMatch(/الحد الأقصى للكمية/);
    expect(damagedItemError({ quantity: MAX_ITEM_QUANTITY + 1, costPrice: 1 })).toBeTruthy();
    expect(damagedItemError({ quantity: 1, costPrice: 1e15 })).toMatch(/الحد الأقصى لسعر التكلفة/);
    expect(damagedItemError({ quantity: 1000, costPrice: 1_000_000 })).toMatch(/إجمالي الخسارة/);
    expect(damagedItemError({ quantity: 0, costPrice: 1 })).toBeTruthy();
    expect(damagedItemError({ quantity: 1.5, costPrice: 1 })).toBeTruthy();
    expect(damagedItemError({ quantity: 2, costPrice: 50 })).toBeNull();
  });

  it('throws from addDamagedItem and updateDamagedItem for absurd values', () => {
    expect(() => addDamagedItem({ ...base, quantity: 1e12, costPrice: 1e15, totalLoss: 1e27 })).toThrow(/الحد الأقصى/);
    expect(getDamagedItems()).toHaveLength(0);
    const item = addDamagedItem(base);
    expect(() => updateDamagedItem(item.id, { quantity: 1e12 })).toThrow(/الحد الأقصى للكمية/);
    updateDamagedItem(item.id, { quantity: 3, totalLoss: 150 });
    expect(getDamagedItems().find((entry) => entry.id === item.id)?.quantity).toBe(3);
  });
});
