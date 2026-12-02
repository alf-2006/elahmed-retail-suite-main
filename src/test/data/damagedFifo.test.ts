import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS as K } from '@/config';
import { addDamagedItem, updateDamagedItem, deleteDamagedItem, getDamagedItems } from '@/data/damagedData';
import { getBatches, invalidateBatchesCache } from '@/data/batchesData';
import type { DamagedItem, ProductBatch } from '@/domain/types';

const base = { date: '2026-12-01', productName: 'Synthetic computer', productId: 'p', quantity: 3,
  costPrice: 100, totalLoss: 300, reason: 'Synthetic damage', category: 'computer' as const, addedBy: 'test' };
const batch = (id: string, qty: number, cost: number, date: string): ProductBatch => ({
  id, productId: 'p', inventoryType: 'computer', productName: base.productName, quantity: qty,
  remainingQty: qty, costPrice: cost, salePrice: 300, purchaseDate: date, supplier: '', notes: '', createdAt: date, updatedAt: date,
});
const read = <T,>(key: string): T => JSON.parse(localStorage.getItem(key) ?? '[]');
const stock = () => read<Array<{ id: string; quantity: number }>>(K.COMPUTERS).find(p => p.id === 'p')!.quantity;
const remaining = () => { invalidateBatchesCache(); return getBatches().map(b => [b.id, b.remainingQty]); };
const snapshot = () => Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).sort()
  .map(k => [k, localStorage.getItem(k)]));

beforeEach(() => {
  delete window.electron;
  localStorage.clear();
  invalidateBatchesCache();
  localStorage.setItem(K.COMPUTERS, JSON.stringify([{ id: 'p', name: base.productName, quantity: 5, oldCostPrice: 100, newCostPrice: 100, salePrice: 300 }]));
  localStorage.setItem(K.BATCHES, JSON.stringify([batch('old', 2, 100, '2026-01-01'), batch('new', 3, 200, '2026-02-01')]));
});
afterEach(() => { vi.restoreAllMocks(); delete window.electron; });

describe('linked damaged FIFO business writes (real browser storage)', () => {
  it('consumes two costs, retains an exhausted lot, and deletion restores the original lots after reload', () => {
    const saved = addDamagedItem(base);
    expect(stock()).toBe(2);
    expect(remaining()).toEqual([['old', 0], ['new', 2]]);
    expect(getDamagedItems()[0]).toMatchObject({ id: saved.id, totalLoss: 300, stockEffect: {
      version: 1, productId: 'p', quantity: 3, unbatchedQuantity: 0,
      allocations: [{ batchId: 'old', quantity: 2, costPrice: 100 }, { batchId: 'new', quantity: 1, costPrice: 200 }],
    } });
    deleteDamagedItem(saved.id);
    expect(stock()).toBe(5);
    expect(remaining()).toEqual([['old', 2], ['new', 3]]);
  });

  it('rejects insufficient on-hand stock without any write', () => {
    const before = snapshot();
    expect(() => addDamagedItem({ ...base, quantity: 6 })).toThrow();
    expect(snapshot()).toEqual(before);
  });

  it('does not use unrelated batches for an unlinked record', () => {
    const before = localStorage.getItem(K.BATCHES);
    const saved = addDamagedItem({ ...base, productId: undefined });
    expect(stock()).toBe(5);
    expect(localStorage.getItem(K.BATCHES)).toBe(before);
    deleteDamagedItem(saved.id);
    expect(stock()).toBe(5);
  });

  it('supports quantity edit and relink with exact restoration', () => {
    localStorage.setItem(K.MOBILES, JSON.stringify([{ id: 'q', name: 'Other', quantity: 4 }]));
    const saved = addDamagedItem(base);
    updateDamagedItem(saved.id, { quantity: 1, totalLoss: 100 });
    expect(stock()).toBe(4);
    expect(remaining()).toEqual([['old', 1], ['new', 3]]);
    updateDamagedItem(saved.id, { productId: 'q', productName: 'Other', quantity: 2, totalLoss: 200 });
    expect(stock()).toBe(5);
    expect(remaining()).toEqual([['old', 2], ['new', 3]]);
    expect(read<Array<{ quantity: number }>>(K.MOBILES)[0].quantity).toBe(2);
    deleteDamagedItem(saved.id);
    expect(read<Array<{ quantity: number }>>(K.MOBILES)[0].quantity).toBe(4);
  });

  it('retains linked historical documents without inferring a FIFO origin', () => {
    const legacy: DamagedItem = { ...base, id: 'documented-50000', costPrice: 25000, totalLoss: 50000, quantity: 2, createdAt: '2026-01-01' };
    localStorage.setItem(K.DAMAGED_ITEMS, JSON.stringify([legacy]));
    const before = snapshot();
    expect(getDamagedItems()[0].totalLoss).toBe(50000);
    expect(snapshot()).toEqual(before);
    expect(() => deleteDamagedItem(legacy.id)).toThrow();
    expect(snapshot()).toEqual(before);
  });

  it('rejects FIFO shortage when batches exist, even if all are exhausted; never synthesizes a fallback lot', () => {
    for (const available of [0, 1]) {
      localStorage.setItem(K.BATCHES, JSON.stringify([{ ...batch('old', 2, 100, '2026-01-01'), remainingQty: available }]));
      const before = snapshot();
      expect(() => addDamagedItem(base)).toThrow(/غير كافية/);
      expect(snapshot()).toEqual(before);
    }
  });

  it('records explicitly unbatched stock and restores no made-up batch, even after later receipts', () => {
    localStorage.removeItem(K.BATCHES);
    const saved = addDamagedItem(base);
    expect(stock()).toBe(2);
    expect(saved.stockEffect).toEqual({ version: 1, productId: 'p', quantity: 3, allocations: [], unbatchedQuantity: 3 });
    localStorage.setItem(K.BATCHES, JSON.stringify([batch('later', 4, 250, '2026-12-02')]));
    const receipts = localStorage.getItem(K.BATCHES);
    deleteDamagedItem(saved.id);
    expect(stock()).toBe(5);
    expect(localStorage.getItem(K.BATCHES)).toBe(receipts);
  });

  it('preserves zero-cost lot provenance and leaves unrelated inventory untouched', () => {
    localStorage.setItem(K.BATCHES, JSON.stringify([{ ...batch('old', 2, 0, '2026-01-01') },
      { ...batch('unrelated', 9, 900, '2020-01-01'), productId: 'unrelated' }]));
    const saved = addDamagedItem({ ...base, quantity: 2 });
    expect(saved.stockEffect?.allocations).toEqual([{ batchId: 'old', quantity: 2, costPrice: 0 }]);
    expect(read<ProductBatch[]>(K.BATCHES).find(b => b.id === 'unrelated')!.remainingQty).toBe(9);
    deleteDamagedItem(saved.id);
    expect(read<ProductBatch[]>(K.BATCHES).find(b => b.id === 'old')!.remainingQty).toBe(2);
  });

  it('keeps original allocations on metadata edits and preserves the FIFO head on resizing', () => {
    const saved = addDamagedItem({ ...base, quantity: 1 });
    updateDamagedItem(saved.id, { quantity: 4 });
    expect(remaining()).toEqual([['old', 0], ['new', 1]]);
    const beforeLots = localStorage.getItem(K.BATCHES);
    const beforeStock = localStorage.getItem(K.COMPUTERS);
    const beforeMovements = localStorage.getItem(K.STOCK_MOVEMENTS);
    updateDamagedItem(saved.id, { reason: 'Metadata only', costPrice: 125 });
    expect(localStorage.getItem(K.BATCHES)).toBe(beforeLots);
    expect(localStorage.getItem(K.COMPUTERS)).toBe(beforeStock);
    expect(localStorage.getItem(K.STOCK_MOVEMENTS)).toBe(beforeMovements);
    updateDamagedItem(saved.id, { quantity: 1 });
    expect(remaining()).toEqual([['old', 1], ['new', 3]]);
    updateDamagedItem(saved.id, { productId: undefined });
    expect(stock()).toBe(5);
    expect(getDamagedItems()[0].stockEffect).toBeUndefined();
    deleteDamagedItem(saved.id);
    expect(stock()).toBe(5);
  });

  it('leaves both products, lots and document unchanged when a relink cannot consume the new stock', () => {
    localStorage.setItem(K.MOBILES, JSON.stringify([{ id: 'q', name: 'Other', quantity: 1 }]));
    const saved = addDamagedItem(base);
    const before = snapshot();
    expect(() => updateDamagedItem(saved.id, { productId: 'q', quantity: 2 })).toThrow();
    expect(snapshot()).toEqual(before);
  });

  it('blocks restoration if the exact original batch is missing, reassigned, recosted or already full', () => {
    for (const defect of ['missing', 'reassigned', 'recosted', 'full']) {
      localStorage.clear();
      localStorage.setItem(K.COMPUTERS, JSON.stringify([{ id: 'p', name: base.productName, quantity: 5 }]));
      localStorage.setItem(K.BATCHES, JSON.stringify([batch('old', 2, 100, '2026-01-01'), batch('new', 3, 200, '2026-02-01')]));
      const saved = addDamagedItem(base);
      const damaged = read<ProductBatch[]>(K.BATCHES).flatMap(b => b.id !== 'old' ? [b]
        : defect === 'missing' ? [] : [{ ...b, ...(defect === 'reassigned' ? { productId: 'other' }
          : defect === 'recosted' ? { costPrice: 999 } : { remainingQty: b.quantity }) }]);
      localStorage.setItem(K.BATCHES, JSON.stringify(damaged));
      const before = snapshot();
      expect(() => deleteDamagedItem(saved.id)).toThrow(/الدفعة الأصلية/);
      expect(snapshot()).toEqual(before);
    }
  });

  it('keeps unlinked historical docs editable/deletable and does not normalize unrelated old documents on new writes', () => {
    const old = { id: 'old', productName: 'Old manual', quantity: 2, estimatedLoss: 50000, date: '2020-01-01',
      notes: 'Keep unknown fields', inventoryType: 'other', extraField: 'retained' };
    localStorage.setItem(K.DAMAGED_ITEMS, JSON.stringify([old]));
    const saved = addDamagedItem(base);
    expect(read<Record<string, unknown>[]>(K.DAMAGED_ITEMS)[0]).toEqual(old);
    updateDamagedItem('old', { reason: 'Clarified' });
    expect(stock()).toBe(2);
    deleteDamagedItem('old');
    expect(getDamagedItems().map(d => d.id)).toEqual([saved.id]);
  });

  it('preserves the explicit loss on a historical metadata edit instead of recalculating from an absent/zero unit cost', () => {
    localStorage.setItem(K.DAMAGED_ITEMS, JSON.stringify([{ ...base, id: 'legacy', costPrice: 0,
      totalLoss: 50000, quantity: 2, createdAt: '2026-01-01' }]));
    updateDamagedItem('legacy', { reason: 'Clarified' });
    expect(getDamagedItems()[0]).toMatchObject({ totalLoss: 50000, quantity: 2, costPrice: 0 });
    expect(stock()).toBe(5);
    expect(remaining()).toEqual([['old', 2], ['new', 3]]);
  });

  it('archives/restores a unique car without inventing a quantity field or lot', () => {
    localStorage.setItem(K.CARS, JSON.stringify([{ id: 'car', name: 'Synthetic car', isArchived: false }]));
    const saved = addDamagedItem({ ...base, productId: 'car', productName: 'Synthetic car', quantity: 1 });
    expect(read<Array<{ isArchived: boolean }>>(K.CARS)[0].isArchived).toBe(true);
    expect(saved.stockEffect?.unbatchedQuantity).toBe(1);
    deleteDamagedItem(saved.id);
    expect(read<Array<{ isArchived: boolean }>>(K.CARS)[0].isArchived).toBe(false);
    expect(stock()).toBe(5);
  });

  it.each([K.COMPUTERS, K.BATCHES, K.STOCK_MOVEMENTS, K.DAMAGED_ITEMS])('compensates a caught write failure at %s without partial effects', key => {
    const before = snapshot();
    const realSet = localStorage.setItem.bind(localStorage);
    let failed = false;
    vi.spyOn(localStorage, 'setItem').mockImplementation((target, value) => {
      if (target === key && !failed) { failed = true; throw new Error('Synthetic quota/write failure'); }
      realSet(target, value);
    });
    expect(() => addDamagedItem(base)).toThrow(/تعذر حفظ الهالك/);
    expect(failed).toBe(true);
    expect(snapshot()).toEqual(before);
  });

  it('explicitly reports incomplete compensation rather than claiming browser atomicity', () => {
    const realSet = localStorage.setItem.bind(localStorage);
    let stockWrites = 0;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === K.COMPUTERS && ++stockWrites > 1) throw new Error('Synthetic rollback failure');
      if (key === K.BATCHES) throw new Error('Synthetic write failure');
      realSet(key, value);
    });
    expect(() => addDamagedItem(base)).toThrow(/تعذر التراجع الكامل.*تغييرات جزئية/);
    expect(stock()).toBe(2);
    expect(getDamagedItems()).toHaveLength(0);
  });

  it('does not turn corrupt batch storage into an unbatched fallback', () => {
    localStorage.setItem(K.BATCHES, '{corrupt');
    const before = snapshot();
    expect(() => addDamagedItem(base)).toThrow();
    expect(snapshot()).toEqual(before);
  });

  it.each([null, { ok: false, error: 'Explicit native failure' }])('fails closed on missing/failed new IPC instead of falling back to old writes', reply => {
    const before = snapshot();
    const sendSync = vi.fn((_channel: string, ..._args: unknown[]) => reply);
    window.electron = { ipcRenderer: { sendSync, invoke: vi.fn(async () => null), on: vi.fn(), removeListener: vi.fn() } };
    expect(() => addDamagedItem(base)).toThrow();
    expect(sendSync).toHaveBeenCalledTimes(1);
    expect(sendSync.mock.calls[0][0]).toBe('db-sync:damaged_items:commitStockChange');
    expect(snapshot()).toEqual(before);
  });
});
