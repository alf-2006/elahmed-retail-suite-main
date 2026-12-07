import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Database from 'better-sqlite3';
import { addDamagedItem, updateDamagedItem, deleteDamagedItem, getDamagedItems, saveDamagedItems } from '@/data/damagedData';
import { invalidateBatchesCache, getBatches } from '@/data/batchesData';
import { getAllMovements } from '@/repositories/stockRepository';
import { stockDocument } from '@/domain/damagedStock';
import { getCars, invalidateCarsCache } from '@/data/carsData';

const state = vi.hoisted(() => ({ dir: '', handlers: new Map<string, (event: { returnValue?: unknown }, ...args: unknown[]) => void>() }));
vi.mock('electron', () => ({
  app: { isPackaged: true, getPath: () => state.dir },
  ipcMain: { handle: vi.fn(), on: (channel: string, handler: (event: { returnValue?: unknown }, ...args: unknown[]) => void) => state.handlers.set(channel, handler) },
}));
// Keep main-process dependencies out of renderer tsc's include graph.
const { initializeDatabase } = await import('../../../electron/' + 'db') as { initializeDatabase: () => Database.Database };
const { runDataMigration } = await import('../../../electron/' + 'migration') as { runDataMigration: (db: Database.Database) => void };
const { setupIpcHandlers } = await import('../../../electron/' + 'ipcHandlers') as { setupIpcHandlers: (db: Database.Database) => void };
let db: Database.Database;
const base = { date: '2026-12-01', productName: 'Synthetic computer', productId: 'p', quantity: 3, costPrice: 100,
  totalLoss: 300, reason: 'Synthetic damage', category: 'computer' as const, addedBy: 'test' };
function invoke(channel: string, ...args: unknown[]) {
  const event: { returnValue?: unknown } = {};
  const handler = state.handlers.get(channel);
  if (!handler) throw new Error(`Unsupported channel ${channel}`);
  handler(event, ...args);
  return event.returnValue;
}
function attach() {
  setupIpcHandlers(db);
  window.electron = { ipcRenderer: { sendSync: invoke } } as NonNullable<typeof window.electron>;
}
function seed() {
  db.prepare("INSERT INTO products (id, name, source, quantity, newCostPrice, salePrice, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, '2026-01-01', '2026-01-01')")
    .run('p', base.productName, 'computer', 5, 100, 300);
  const insert = db.prepare(`INSERT INTO product_batches
    (id, productId, quantity, remainingQty, costPrice, salePrice, purchaseDate, createdAt, updatedAt, inventoryType, productName)
    VALUES (?, 'p', ?, ?, ?, 300, ?, ?, ?, 'computer', 'Synthetic computer')`);
  insert.run('old', 2, 2, 100, '2026-01-01', '2026-01-01', '2026-01-01');
  insert.run('new', 3, 3, 200, '2026-02-01', '2026-02-01', '2026-02-01');
}
const qty = () => (db.prepare('SELECT quantity FROM products WHERE id = ?').get('p') as { quantity: number }).quantity;
const lots = () => db.prepare('SELECT id, remainingQty FROM product_batches ORDER BY purchaseDate').all();
function assertCloneSafe(value: unknown): void {
  if (value === null || value === undefined || typeof value !== 'object') return;
  if (Array.isArray(value)) { value.forEach(assertCloneSafe); return; }
  expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
  Object.values(value).forEach(assertCloneSafe);
}
function expectExactKeys(value: unknown, keys: string[]): void {
  expect(Object.keys(value as object).sort()).toEqual([...keys].sort());
}
const snapshot = () => Object.fromEntries(['products', 'accessories', 'cars_inventory', 'product_batches', 'stock_movements', 'damaged_items']
  .map(table => [table, db.prepare(`SELECT * FROM ${table} ORDER BY id`).all()]));

beforeEach(() => {
  state.dir = mkdtempSync(join(tmpdir(), 'retail-f24-fifo-'));
  db = initializeDatabase();
  runDataMigration(db);
  state.handlers.clear();
  attach();
  seed();
  invalidateBatchesCache();
  invalidateCarsCache();
});
afterEach(() => {
  delete window.electron;
  db.close();
  rmSync(state.dir, { recursive: true, force: true });
  vi.restoreAllMocks();
  invalidateBatchesCache();
});

describe('transactional native damaged FIFO through the production renderer IPC API', () => {
  it('consumes two costs, persists provenance through process-style reopen, restores the exhausted exact lot and links movements', () => {
    // Prime both caches before the new command writes directly to SQLite.
    getBatches();
    getAllMovements();
    const saved = addDamagedItem(base, 'operator');
    expect(qty()).toBe(2);
    expect(lots()).toEqual([{ id: 'old', remainingQty: 0 }, { id: 'new', remainingQty: 2 }]);
    expect(saved.stockEffect).toEqual({ version: 1, productId: 'p', quantity: 3, unbatchedQuantity: 0,
      allocations: [{ batchId: 'old', quantity: 2, costPrice: 100 }, { batchId: 'new', quantity: 1, costPrice: 200 }] });
    expect(getBatches().find(b => b.id === 'old')!.remainingQty).toBe(0);
    expect(getAllMovements()).toHaveLength(1);
    expect(db.prepare('SELECT referenceId, userId, quantityChange FROM stock_movements').get())
      .toEqual({ referenceId: saved.id, userId: 'operator', quantityChange: -3 });
    const before = snapshot();
    db.close();
    db = initializeDatabase();
    runDataMigration(db);
    attach();
    expect(snapshot()).toEqual(before);
    expect(getDamagedItems()[0].stockEffect).toEqual(saved.stockEffect);
    deleteDamagedItem(saved.id, 'operator');
    expect(qty()).toBe(5);
    expect(lots()).toEqual([{ id: 'old', remainingQty: 2 }, { id: 'new', remainingQty: 3 }]);
    expect(getDamagedItems()).toHaveLength(0);
  });

  it('edits up/down, relinks to accessory inventory, unlinks, and deletes without double consumption', () => {
    db.prepare(`INSERT INTO accessories (id, name, inventoryType, quantity) VALUES ('q', 'Other', 'mobile_accessory', 4)`).run();
    const saved = addDamagedItem({ ...base, quantity: 1 });
    updateDamagedItem(saved.id, { quantity: 4 });
    expect(qty()).toBe(1);
    expect(lots()).toEqual([{ id: 'old', remainingQty: 0 }, { id: 'new', remainingQty: 1 }]);
    updateDamagedItem(saved.id, { quantity: 1 });
    expect(qty()).toBe(4);
    expect(lots()).toEqual([{ id: 'old', remainingQty: 1 }, { id: 'new', remainingQty: 3 }]);
    updateDamagedItem(saved.id, { productId: 'q', quantity: 2 });
    expect(qty()).toBe(5);
    expect((db.prepare('SELECT quantity FROM accessories WHERE id = ?').get('q') as { quantity: number }).quantity).toBe(2);
    expect(getDamagedItems()[0].stockEffect?.unbatchedQuantity).toBe(2);
    updateDamagedItem(saved.id, { productId: undefined });
    expect((db.prepare('SELECT quantity FROM accessories WHERE id = ?').get('q') as { quantity: number }).quantity).toBe(4);
    expect(getDamagedItems()[0].productId).toBeUndefined();
    expect(getDamagedItems()[0].stockEffect).toBeUndefined();
    deleteDamagedItem(saved.id);
    expect(qty()).toBe(5);
  });

  it('fails before all writes for on-hand or FIFO shortage, including exhausted history', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const before = snapshot();
    expect(() => addDamagedItem({ ...base, quantity: 6 })).toThrow();
    expect(snapshot()).toEqual(before);
    db.prepare('UPDATE product_batches SET remainingQty = 0').run();
    const exhausted = snapshot();
    expect(() => addDamagedItem(base)).toThrow(/غير كافية/);
    expect(snapshot()).toEqual(exhausted);
  });

  it('rolls back product, batches and movements when the document persistence fails', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    db.exec(`CREATE TRIGGER fail_damage BEFORE INSERT ON damaged_items BEGIN SELECT RAISE(ABORT, 'synthetic write failure'); END;`);
    const before = snapshot();
    expect(() => addDamagedItem(base)).toThrow(/synthetic write failure/);
    expect(snapshot()).toEqual(before);
  });

  it('rolls back old-product restoration if a relink has insufficient new stock', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const saved = addDamagedItem(base);
    db.prepare(`INSERT INTO products (id, name, source, quantity) VALUES ('q', 'Other', 'mobile', 1)`).run();
    const before = snapshot();
    expect(() => updateDamagedItem(saved.id, { productId: 'q', quantity: 2 })).toThrow();
    expect(snapshot()).toEqual(before);
  });

  it('blocks restoration when an original lot is missing instead of creating or guessing one', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const saved = addDamagedItem(base);
    db.prepare('DELETE FROM product_batches WHERE id = ?').run('old');
    const before = snapshot();
    expect(() => deleteDamagedItem(saved.id)).toThrow(/الدفعة الأصلية/);
    expect(snapshot()).toEqual(before);
  });

  it('retains a legitimate historical 50,000 document and allows only non-stock metadata edits', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    db.prepare(`INSERT INTO damaged_items (id, productName, productId, quantity, costPrice, estimatedLoss, date, createdAt, notes)
      VALUES ('legacy', 'Historical', 'p', 2, 25000, 50000, '2026-01-01', '2026-01-01', 'retain')`).run();
    const before = snapshot();
    runDataMigration(db);
    expect(snapshot()).toEqual(before);
    expect(getDamagedItems().find(d => d.id === 'legacy')?.totalLoss).toBe(50000);
    expect(() => deleteDamagedItem('legacy')).toThrow(/قديم/);
    expect(() => updateDamagedItem('legacy', { quantity: 1 })).toThrow(/قديم/);
    expect(snapshot()).toEqual(before);
    updateDamagedItem('legacy', { reason: 'Clarified historical reason' });
    expect(qty()).toBe(5);
    expect(lots()).toEqual([{ id: 'old', remainingQty: 2 }, { id: 'new', remainingQty: 3 }]);
    expect(db.prepare('SELECT estimatedLoss, notes, stockEffect FROM damaged_items WHERE id = ?').get('legacy'))
      .toEqual({ estimatedLoss: 50000, notes: 'retain', stockEffect: null });
  });

  it('adds only nullable provenance to a pre-repair damaged table without inferring historical lot effects', () => {
    db.exec('ALTER TABLE damaged_items DROP COLUMN stockEffect');
    db.prepare(`INSERT INTO damaged_items (id, productName, productId, quantity, costPrice, estimatedLoss, date, createdAt)
      VALUES ('old-schema', 'Historical', 'p', 2, 25000, 50000, '2026-01-01', '2026-01-01')`).run();
    const before = db.prepare('SELECT * FROM damaged_items WHERE id = ?').get('old-schema') as Record<string, unknown>;
    const beforeLots = lots();
    runDataMigration(db);
    expect(db.prepare('SELECT * FROM damaged_items WHERE id = ?').get('old-schema')).toEqual({ ...before, stockEffect: null });
    expect(lots()).toEqual(beforeLots);
    expect(qty()).toBe(5);
  });

  it('does not recalculate a documented old loss on a reason-only edit when its unit-cost field is zero', () => {
    db.prepare(`INSERT INTO damaged_items (id, productName, productId, quantity, costPrice, estimatedLoss, date, createdAt)
      VALUES ('old-loss', 'Historical', 'p', 2, 0, 50000, '2026-01-01', '2026-01-01')`).run();
    updateDamagedItem('old-loss', { reason: 'Clarified' });
    expect(db.prepare('SELECT quantity, costPrice, estimatedLoss, stockEffect FROM damaged_items WHERE id = ?').get('old-loss'))
      .toEqual({ quantity: 2, costPrice: 0, estimatedLoss: 50000, stockEffect: null });
    expect(qty()).toBe(5);
  });

  it('archives and restores a unique car without losing it from the native/cache restoration path', () => {
    db.prepare(`INSERT INTO cars_inventory (id, name, model, year, condition, createdAt, updatedAt)
      VALUES ('car', 'Synthetic car', 'Synthetic', 2026, 'used', '2026-01-01', '2026-01-01')`).run();
    expect(getCars()).toHaveLength(1);
    const saved = addDamagedItem({ ...base, productId: 'car', productName: 'Synthetic car', quantity: 1 });
    expect(getCars()).toHaveLength(0);
    expect(saved.stockEffect?.unbatchedQuantity).toBe(1);
    deleteDamagedItem(saved.id);
    expect(getCars()).toHaveLength(1);
    expect(qty()).toBe(5);
  });

  it('preserves provenance through old snapshot add/update/get IPC without stock side effects', () => {
    const saved = addDamagedItem(base);
    saveDamagedItems([saved]);
    expect(getDamagedItems()[0].stockEffect).toEqual(saved.stockEffect);
    expect(qty()).toBe(2);
    const raw = invoke('db-sync:damaged_items:get') as Array<Record<string, unknown>>;
    expect(typeof raw[0].stockEffect).toBe('string');
    expect(stockDocument(raw[0]).stockEffect).toEqual(saved.stockEffect);
    invoke('db-sync:damaged_items:delete', saved.id);
    invoke('db-sync:damaged_items:add', { ...raw[0], stockEffect: saved.stockEffect });
    expect(getDamagedItems().find(d => d.id === saved.id)?.stockEffect).toEqual(saved.stockEffect);
    expect(qty()).toBe(2);
  });

  it('records the exact packaged IPC sequence and its raw damage result', () => {
    const productId = 'qa-packaged-damage-product';
    const now = '2026-12-01T00:00:00.000Z';
    const product = invoke('db-sync:products:add', {
      id: productId, name: 'QA damaged product', source: 'computer', quantity: 2,
      newCostPrice: 100, salePrice: 200, createdAt: now, updatedAt: now,
    });
    const batch = invoke('db-sync:product_batches:add', {
      id: 'qa-damage-batch', productId, productName: 'QA damaged product',
      inventoryType: 'computer', costPrice: 100, salePrice: 200, quantity: 2,
      remainingQty: 2, purchaseDate: now, createdAt: now, updatedAt: now,
    });
    expect(product).toMatchObject({ id: productId, quantity: 2 });
    expect(batch).toMatchObject({ id: 'qa-damage-batch', remainingQty: 2 });
    expectExactKeys(product, ['id', 'name', 'model', 'barcode', 'deviceType', 'category', 'condition', 'storage', 'ram', 'color', 'brand', 'description', 'boxNumber', 'taxExcluded', 'quantity', 'oldCostPrice', 'newCostPrice', 'salePrice', 'profitMargin', 'minStock', 'supplier', 'source', 'warehouseId', 'serialNumber', 'imei2', 'processor', 'isArchived', 'notes', 'image', 'createdAt', 'updatedAt', 'deletedAt']);
    expectExactKeys(batch, ['id', 'productId', 'inventoryType', 'productName', 'costPrice', 'salePrice', 'quantity', 'remainingQty', 'purchaseDate', 'supplier', 'notes', 'createdAt', 'updatedAt']);
    const batchList = invoke('db-sync:product_batches:get');
    assertCloneSafe(product); assertCloneSafe(batch); assertCloneSafe(batchList);
    expectExactKeys((batchList as unknown[])[0], ['id', 'productId', 'inventoryType', 'productName', 'costPrice', 'salePrice', 'quantity', 'remainingQty', 'purchaseDate', 'supplier', 'notes', 'createdAt', 'updatedAt']);
    expect((batchList as Array<{ id: string }>).some((row) => row.id === 'qa-damage-batch')).toBe(true);
    const before = db.prepare('SELECT quantity FROM products WHERE id = ?').get(productId);
    const damaged = invoke('db-sync:damaged_items:commitStockChange', {
      expected: null,
      next: { id: 'qa-damaged-1', productName: 'QA damaged product', productId,
        quantity: 2, costPrice: 100, totalLoss: 200, reason: 'QA packaged damage',
        category: 'computer', addedBy: 'qa-packaged-cashier', date: '2026-12-01', createdAt: now },
      userId: 'qa-packaged-cashier', requestId: 'local-qa-damage',
    });
    const after = db.prepare('SELECT quantity FROM products WHERE id = ?').get(productId);
    const batchAfter = db.prepare('SELECT id, quantity, remainingQty FROM product_batches WHERE id = ?').get('qa-damage-batch');
    const startupLog = readFileSync(join(state.dir, 'startup.log'), 'utf8');
    expect(startupLog).toMatch(/commitStockChange begin .*local-qa-damage/);
    expect(startupLog).toMatch(/commitStockChange end .*local-qa-damage/);
    console.log(JSON.stringify({ product, batch, before, damaged, after, batchAfter }));
    expect((damaged as { ok: boolean }).ok).toBe(true);
    assertCloneSafe(damaged);
    expectExactKeys(damaged, ['ok', 'item']);
    expectExactKeys((damaged as { item: unknown }).item, ['id', 'productName', 'productId', 'category', 'quantity', 'costPrice', 'totalLoss', 'reason', 'addedBy', 'date', 'createdAt', 'stockEffect']);
    expect(after).toEqual({ quantity: 0 });
    expect(batchAfter).toMatchObject({ id: 'qa-damage-batch', quantity: 2, remainingQty: 0 });
  });

  it('rejects stale stock command replay without a second deduction', () => {
    const saved = addDamagedItem(base);
    const before = snapshot();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(invoke('db-sync:damaged_items:commitStockChange', { expected: null, next: saved })).toMatchObject({ ok: false });
    expect(snapshot()).toEqual(before);
  });
});
