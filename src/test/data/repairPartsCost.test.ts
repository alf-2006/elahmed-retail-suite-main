import { beforeEach, describe, expect, it } from 'vitest';
import { computeRepairPartsCost } from '@/data/repairsData';
import { mobileSparePartsDB } from '@/data/subInventoryData';

beforeEach(() => {
  localStorage.clear();
});

describe('تكلفة قطع الصيانة', () => {
  it('تستخدم سعر شراء القطعة من المخزون وليس سعر بيعها', () => {
    const part = mobileSparePartsDB.add({
      name: 'شاشة',
      category: 'شاشات',
      quantity: 5,
      costPrice: 50,
      salePrice: 100,
      minStock: 1,
    });
    expect(computeRepairPartsCost([
      { part_id: part.id, qty: 2, unit_cost: 100 },
    ])).toBe(100); // 2 × تكلفة 50، وليس 2 × سعر بيع 100
  });

  it('ترجع للسعر المخزَّن للقطع غير المرتبطة بالمخزون', () => {
    expect(computeRepairPartsCost([
      { part_id: 'custom-1', qty: 3, unit_cost: 20 },
    ])).toBe(60);
  });

  it('تفضّل التكلفة القادمة من قاعدة البيانات عند وجودها', () => {
    expect(computeRepairPartsCost([
      { part_id: 'custom-2', qty: 2, unit_cost: 100, partCostPrice: 40 },
    ])).toBe(80);
  });
});
