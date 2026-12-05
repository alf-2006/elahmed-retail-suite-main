import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { processSale } from '@/services/saleService';
import { invalidateBatchesCache } from '@/data/batchesData';
import * as batchService from '@/services/batchService';
import { MAX_CASH_CHANGE } from '@/domain/cashChange';
import type { CartItem } from '@/domain/types';
import { seedOrdinaryTrial } from '@/test/licenseFixture';

// setup.ts replaces localStorage with a plain object. Use jsdom's actual Storage
// engine here (isolated sessionStorage backing, exposed through the local API).
Object.defineProperty(globalThis, 'localStorage', { value: window.sessionStorage, writable: true });

const cart: CartItem[] = [{
  product: {
    id: 'f24-local', name: 'F24 synthetic phone', model: 'fixture', barcode: 'F24',
    category: 'mobiles', source: 'mobile', supplier: 'fixture', quantity: 2,
    sellingPrice: 200, costPrice: 100, minimumMarginPct: 0,
    createdAt: '2026-01-01', updatedAt: '2026-01-01', deletedAt: null,
  }, qty: 1, lineDiscount: 10,
}];
// Reflect.apply also runs this regression against the old seven-argument API.
// Net total is 180, not the undiscounted 200 shown on the product.
const commit = (tendered: number) => Reflect.apply(processSale, undefined,
  [cart, 10, 'cash', 'f24-tester', 'Local tester', undefined, undefined, tendered]);
const snapshot = () => Object.fromEntries(Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)!)
  .sort().map(key => [key, localStorage.getItem(key)]));

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  seedOrdinaryTrial();
  localStorage.setItem(STORAGE_KEYS.BATCHES, JSON.stringify([{
    id: 'f24-batch', productId: 'f24-local', productName: 'F24 synthetic phone',
    inventoryType: 'mobiles', costPrice: 100, salePrice: 200,
    quantity: 2, remainingQty: 2, purchaseDate: '2026-01-01',
    supplier: 'fixture', notes: '', createdAt: '2026-01-01', updatedAt: '2026-01-01',
  }]));
  localStorage.setItem('gx_invoice_counter_sales', '7');
  // Seed a machine id so audit initialization is not mistaken for a sale write.
  localStorage.setItem(STORAGE_KEYS.MACHINE_ID, 'f24-local-machine');
  invalidateBatchesCache();
});

describe('F-19 cash validation at sale commit (real localStorage/FIFO)', () => {
  it.each([999999999, 999999999999, 180 + MAX_CASH_CHANGE + 0.01, 0, -1, 179.99, NaN, Infinity, -Infinity])(
    'rejects %s before invoice allocation, FIFO commit or any storage write', tendered => {
      const before = snapshot();
      const fifo = vi.spyOn(batchService, 'bulkCommitFIFOSales');
      const writes = vi.spyOn(Storage.prototype, 'setItem');
      expect(() => commit(tendered)).toThrow();
      expect(fifo).not.toHaveBeenCalled();
      expect(writes).not.toHaveBeenCalled();
      expect(snapshot()).toEqual(before);
    },
  );
  it.each([180, 200, 180 + MAX_CASH_CHANGE])('accepts %s with one FIFO commit and normal sale effects', tendered => {
    const fifo = vi.spyOn(batchService, 'bulkCommitFIFOSales');
    const result = commit(tendered);
    expect(result.sale.total).toBe(180);
    expect(result.stockMovements).toHaveLength(1);
    expect(result.stockMovements[0].quantityChange).toBe(-1);
    expect(result.auditEntries).toHaveLength(1);
    expect(fifo).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.BATCHES)!)[0].remainingQty).toBe(1);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('8');
    // Tender/change are UI-only, not inflated revenue stored on Sale.
    expect(result.sale).not.toHaveProperty('amountTendered');
    expect(result.sale).not.toHaveProperty('change');
  });
  it('preserves legacy callers that imply exact cash payment', () => {
    expect(processSale(cart, 10, 'cash', 'f24-tester', 'Local tester').sale.total).toBe(180);
  });
});
