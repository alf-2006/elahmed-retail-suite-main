import { beforeEach, describe, expect, it } from 'vitest';
import { itemPricesError, priceFieldError, assertItemPrices } from '@/domain/itemPrices';
import { MAX_MONEY_AMOUNT } from '@/domain/money';
import { addMobile, getMobiles, updateMobile } from '@/data/mobilesData';
import { addComputer, getComputers } from '@/data/computersData';
import { addDevice, getDevices } from '@/data/devicesData';

const baseMobile = {
  name: 'منتج اختبار',
  deviceType: 'mobile' as const,
  quantity: 1,
  serialNumber: 'PRICETEST1',
  storage: '128',
  ram: '8',
  color: 'أسود',
  oldCostPrice: 0,
  supplier: '',
  notes: '',
  description: '',
};

describe('itemPrices guard', () => {
  it('accepts normal prices', () => {
    expect(itemPricesError({ oldCostPrice: 0, newCostPrice: 10000, salePrice: 12000 })).toBeNull();
    expect(itemPricesError({ costPrice: MAX_MONEY_AMOUNT, sellingPrice: MAX_MONEY_AMOUNT })).toBeNull();
  });

  it('rejects prices above the limit with an Arabic message', () => {
    expect(priceFieldError(1e15, 'سعر البيع')).toContain('لا يمكن أن يتجاوز');
    expect(itemPricesError({ newCostPrice: 1e15 })).toContain('لا يمكن أن يتجاوز');
    expect(itemPricesError({ salePrice: MAX_MONEY_AMOUNT + 1 })).toContain('لا يمكن أن يتجاوز');
  });

  it('rejects negative, NaN and Infinity', () => {
    expect(itemPricesError({ newCostPrice: -1 })).not.toBeNull();
    expect(itemPricesError({ salePrice: Number.NaN })).not.toBeNull();
    expect(itemPricesError({ purchasePrice: Number.POSITIVE_INFINITY })).not.toBeNull();
  });

  it('throws through assertItemPrices', () => {
    expect(() => assertItemPrices({ salePrice: 1e15 })).toThrow(/لا يمكن أن يتجاوز/);
    expect(() => assertItemPrices({ salePrice: 100 })).not.toThrow();
  });
});

describe('inventory data layers reject bad prices', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('addMobile refuses 1e15 and saves nothing', () => {
    const before = getMobiles().length;
    expect(() => addMobile({ ...baseMobile, oldCostPrice: 1e15, newCostPrice: 1e15, salePrice: 2e15 })).toThrow();
    expect(getMobiles().length).toBe(before);
    expect(() => addMobile({ ...baseMobile, newCostPrice: 1000, salePrice: 1500 })).not.toThrow();
    expect(getMobiles().length).toBe(before + 1);
  });

  it('updateMobile refuses an out-of-range sale price', () => {
    addMobile({ ...baseMobile, newCostPrice: 1000, salePrice: 1500 });
    const item = getMobiles().find((m) => m.serialNumber === 'PRICETEST1');
    expect(item).toBeTruthy();
    expect(() => updateMobile(item!.id, { ...item!, salePrice: 1e15 })).toThrow();
    expect(getMobiles().find((m) => m.id === item!.id)?.salePrice).toBe(1500);
  });

  it('addComputer and addDevice refuse huge prices', () => {
    expect(() => addComputer({ name: 'كمبيوتر', category: 'laptop', quantity: 1, newCostPrice: 1e15, salePrice: 1e15 } as never)).toThrow();
    expect(() => addDevice({ name: 'جهاز', category: 'tv', quantity: 1, newCostPrice: 1e15 } as never)).toThrow();
    expect(getComputers().some((c) => c.name === 'كمبيوتر')).toBe(false);
    expect(getDevices().some((d) => d.name === 'جهاز')).toBe(false);
  });
});

describe('repair part price limits', () => {
  it('rejects huge and negative repair part prices', async () => {
    const { repairPartPricesError } = await import('@/data/repairsData');
    expect(repairPartPricesError({ unit_cost: 800, selling_price: 1200 })).toBeNull();
    expect(repairPartPricesError({ unit_cost: 1e15, selling_price: 2e15 })).toContain('لا يمكن أن يتجاوز');
    expect(repairPartPricesError({ unit_cost: -1 })).not.toBeNull();
  });

  it('addRepairPart throws and saves nothing for 1e15', async () => {
    localStorage.clear();
    const { addRepairPart, getRepairParts } = await import('@/data/repairsData');
    const before = (await getRepairParts()).length;
    await expect(addRepairPart({ name: 'قطعة', unit_cost: 1e15, selling_price: 2e15 })).rejects.toThrow();
    expect((await getRepairParts()).length).toBe(before);
  });
});

describe('item quantity limits', () => {
  it('rejects absurd, negative and fractional quantities', async () => {
    const { itemQuantityError } = await import('@/domain/itemPrices');
    expect(itemQuantityError(5)).toBeNull();
    expect(itemQuantityError(0)).toBeNull();
    expect(itemQuantityError(1_000_000_000)).toContain('لا يمكن أن تتجاوز');
    expect(itemQuantityError(-1)).not.toBeNull();
    expect(itemQuantityError(1.5)).toContain('عدد صحيح');
  });
  it('addComputer throws for a billion-unit quantity', async () => {
    localStorage.clear();
    const { addComputer, getComputers } = await import('@/data/computersData');
    const before = getComputers().length;
    expect(() => addComputer({ name: 'كمية ضخمة', category: 'لابتوبات', quantity: 1_000_000_000, oldCostPrice: 10, newCostPrice: 10, salePrice: 20, profitMargin: 10, condition: 'new', deviceType: 'computer', model: '', color: '', notes: '', description: '', barcode: undefined } as never)).toThrow();
    expect(getComputers().length).toBe(before);
  });
});
