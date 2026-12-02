import { describe, expect, it } from 'vitest';
import { planDamagedStockChange, parseDamagedStockEffect } from '@/domain/damagedStock';
import type { DamagedItem, ProductBatch } from '@/domain/types';

const item: DamagedItem = { id: 'damage', productId: 'p', productName: 'Synthetic', date: '2026-12-01', quantity: 3,
  costPrice: 999, totalLoss: 2997, reason: 'Synthetic', category: 'computer', addedBy: 'test', createdAt: '2026-12-01' };
const product = { id: 'p', name: 'Synthetic', quantity: 5 };
const lot = (id: string, quantity: number, costPrice: number, date: string): ProductBatch => ({ id, productId: 'p',
  inventoryType: 'computer', productName: 'Synthetic', quantity, remainingQty: quantity, costPrice, salePrice: 1000,
  purchaseDate: date, createdAt: date, updatedAt: date, notes: '', supplier: '' });
const batches = [lot('old', 2, 100, '2026-01-01'), lot('new', 3, 200, '2026-02-01')];

describe('pure damaged stock planner', () => {
  it('plans oldest-first regardless of input ordering without mutating any input', () => {
    const inputs = { product, item, batches };
    const before = JSON.stringify(inputs);
    const plan = planDamagedStockChange(null, item, [product], [...batches].reverse());
    expect(JSON.stringify(inputs)).toBe(before);
    expect(plan.item?.stockEffect?.allocations).toEqual([
      { batchId: 'old', quantity: 2, costPrice: 100 }, { batchId: 'new', quantity: 1, costPrice: 200 },
    ]);
    expect(plan.item?.totalLoss).toBe(2997); // Entered loss is not silently revalued as a sale.
    expect(plan.movements[0]).toMatchObject({ previousQuantity: 5, newQuantity: 2, referenceId: item.id });
  });

  it('leaves all inputs untouched on a failed relink after planning restoration', () => {
    const created = planDamagedStockChange(null, item, [product], batches);
    const inputs = { previous: created.item!, batches: created.batches, products: [{ ...product, quantity: 2 }, { id: 'q', name: 'Other', quantity: 0 }] };
    const before = JSON.stringify(inputs);
    expect(() => planDamagedStockChange(inputs.previous, { ...inputs.previous, productId: 'q' }, inputs.products, inputs.batches)).toThrow();
    expect(JSON.stringify(inputs)).toBe(before);
  });

  it('retains exact provenance on metadata edits even when another older receipt was added', () => {
    const created = planDamagedStockChange(null, item, [product], batches);
    const previous = created.item!;
    const withReceipt = [...created.batches, lot('backdated', 9, 50, '2020-01-01')];
    const plan = planDamagedStockChange(previous, { ...previous, reason: 'Clarified' }, [{ ...product, quantity: 11 }], withReceipt);
    expect(plan.batches).toBe(withReceipt);
    expect(plan.movements).toEqual([]);
    expect(plan.item?.stockEffect).toEqual(previous.stockEffect);
  });

  it('refuses unknown/corrupt provenance rather than downgrading it to legacy or synthesizing lots', () => {
    expect(() => parseDamagedStockEffect('{corrupt')).toThrow();
    expect(() => parseDamagedStockEffect({ version: 2 })).toThrow();
    const created = planDamagedStockChange(null, item, [product], batches);
    const bad = { ...created.item!, stockEffect: { ...created.item!.stockEffect!, unbatchedQuantity: 10 } };
    expect(() => planDamagedStockChange(bad, null, [{ ...product, quantity: 2 }], created.batches)).toThrow(/لا تطابق/);
  });

  it('permits metadata-only edits for a missing legacy linked product but blocks deletion/resizing/relinking', () => {
    const legacy = { ...item, stockEffect: undefined };
    expect(planDamagedStockChange(legacy, { ...legacy, reason: 'Clarified' }, [], []).movements).toEqual([]);
    for (const next of [null, { ...legacy, quantity: 2 }, { ...legacy, productId: 'q' }, { ...legacy, productId: undefined }]) {
      expect(() => planDamagedStockChange(legacy, next, [], [])).toThrow(/قديم/);
    }
  });

  it('does not infer links or consume stock for an unlinked manual document with the same name', () => {
    const plan = planDamagedStockChange(null, { ...item, productId: undefined }, [product], batches);
    expect(plan.movements).toEqual([]);
    expect(plan.batches).toEqual(batches);
    expect(plan.item?.stockEffect).toBeUndefined();
  });
});
