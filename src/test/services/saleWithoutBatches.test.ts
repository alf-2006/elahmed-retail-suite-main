import { beforeEach, describe, expect, it } from 'vitest';
import { processSale } from '@/services/saleService';
import { saveBatches, getBatches } from '@/data/batchesData';
import { applyFifoCommit } from '@/domain/calculations/fifo';
import { STORAGE_KEYS } from '@/config';
import type { CartItem, ProductBatch } from '@/domain/types';
import { seedOrdinaryTrial } from '@/test/licenseFixture';

function makeProduct(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p-1',
    name: 'منتج بدون دفعات',
    barcode: 'P-1',
    category: 'موبايلات',
    brand: 'Test',
    model: 'X',
    condition: 'new',
    quantity: 2,
    minQuantity: 0,
    costPrice: 1000,
    sellingPrice: 1500,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  } as unknown as CartItem['product'];
}

function cartItem(qty = 1, product = makeProduct()): CartItem {
  return {
    product,
    qty,
    lineDiscount: 0,
  } as unknown as CartItem;
}

function batch(overrides: Partial<ProductBatch>): ProductBatch {
  return {
    id: 'b-1',
    productId: 'p-1',
    remainingQty: 5,
    costPrice: 900,
    salePrice: 1500,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as ProductBatch;
}

describe('applyFifoCommit', () => {
  it('ignores synthetic auto- batches instead of blocking the sale', () => {
    const result = applyFifoCommit([], [
      {
        batches: [{ batchId: 'auto-p-1', qtyFromBatch: 1, costPrice: 100, salePrice: 200, profit: 100 }],
        totalCost: 100,
        totalProfit: 100,
      },
    ]);
    expect(result).toEqual([]);
  });

  it('still throws for a real batch that disappeared', () => {
    expect(() =>
      applyFifoCommit([], [
        {
          batches: [{ batchId: 'real-batch', qtyFromBatch: 1, costPrice: 1, salePrice: 2, profit: 1 }],
          totalCost: 1,
          totalProfit: 1,
        },
      ]),
    ).toThrow(/غير موجودة/);
  });
});

describe('processSale for products without purchase batches', () => {
  beforeEach(() => {
    localStorage.clear();
    seedOrdinaryTrial();
  });

  it('completes the sale instead of failing on the synthetic batch', () => {
    const result = processSale([cartItem(2)], 0, 'cash', 'u1', 'Admin');
    expect(result.sale.total).toBe(3000);
    expect(result.sale.items[0].qty).toBe(2);
    expect(result.stockMovements[0].quantityChange).toBe(-2);
  });

  it('consumes existing batches first and only auto-fills the remainder', () => {
    saveBatches([batch({ id: 'b-1', remainingQty: 1, costPrice: 1000 })]);
    const result = processSale([cartItem(2)], 0, 'cash', 'u1', 'Admin');
    const batches = result.sale.items[0].batches ?? [];
    const real = batches.find((b) => b.batchId === 'b-1');
    const auto = batches.find((b) => b.batchId === 'auto-p-1');
    expect(real?.qtyFromBatch).toBe(1);
    expect(auto?.qtyFromBatch).toBe(1);
    // The real batch is decremented to zero in storage.
    expect(getBatches().find((b) => b.id === 'b-1')?.remainingQty).toBe(0);
  });

  it('numbers invoices from the settings prefix and padding', () => {
    localStorage.setItem(
      STORAGE_KEYS.INVOICE_SETTINGS,
      JSON.stringify({ sales: { prefix: 'SAL-', padding: 4 } }),
    );
    const first = processSale([cartItem(1)], 0, 'cash', 'u1', 'Admin');
    expect(first.sale.invoiceNumber).toBe('SAL-0001');
  });
});
