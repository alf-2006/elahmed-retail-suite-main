import { beforeEach, describe, expect, it } from 'vitest';
import {
  addAccessoryRow,
  addProductRow,
  getAccessoryRows,
  getProductRows,
  normalizeInventoryAccessoryRow,
  normalizeInventoryProductRow,
} from '@/data/inventoryTableBridge';

const KEY = 'test_rows_dedupe';

describe('inventory table bridge dedupe', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('ignores duplicate ids already stored (legacy duplicate rows)', () => {
    const row = normalizeInventoryProductRow({
      id: 'dup-1', name: 'iPhone 12', quantity: 1, oldCostPrice: 100, newCostPrice: 100, salePrice: 150,
    }, 'mobile');
    localStorage.setItem(KEY, JSON.stringify([row, row]));

    const rows = getProductRows('mobile', KEY);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe('dup-1');
  });

  it('does not append a second row with the same id', () => {
    const row = normalizeInventoryProductRow({
      id: 'same-id', name: 'Redmi', quantity: 1, oldCostPrice: 10, newCostPrice: 10, salePrice: 20,
    }, 'mobile');

    addProductRow('mobile', KEY, row);
    addProductRow('mobile', KEY, row);

    const rows = getProductRows('mobile', KEY);
    expect(rows).toHaveLength(1);
  });

  it('dedupes accessory rows too', () => {
    const row = normalizeInventoryAccessoryRow({
      id: 'acc-1', name: 'شاحن', quantity: 2, oldCostPrice: 5, newCostPrice: 5, costPrice: 5, salePrice: 10,
    }, 'accessory');
    localStorage.setItem(KEY, JSON.stringify([row, row]));
    addAccessoryRow('accessory', KEY, row);

    expect(getAccessoryRows('accessory', KEY)).toHaveLength(1);
  });
});
