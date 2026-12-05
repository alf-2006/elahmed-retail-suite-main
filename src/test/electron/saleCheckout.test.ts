import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Database from 'better-sqlite3';
import { initializeDatabase } from '../../../electron/db';
import { runDataMigration } from '../../../electron/migration';
import { setupIpcHandlers } from '../../../electron/ipcHandlers';
import type { CheckoutPayload } from '../../../electron/saleCheckout';

const bridge = vi.hoisted(() => ({ directory: '', listeners: new Map<string, (...args: unknown[]) => void>() }));
vi.mock('electron', () => ({
  app: { isPackaged: true, getPath: () => bridge.directory },
  ipcMain: {
    on: (name: string, listener: (...args: unknown[]) => void) => bridge.listeners.set(name, listener),
    handle: vi.fn(),
  },
}));
let db: InstanceType<typeof Database>;
function call(name: string, payload?: unknown): Record<string, unknown> {
  const event = { returnValue: undefined };
  bridge.listeners.get(name)!(event, payload);
  return event.returnValue as unknown as Record<string, unknown>;
}
function payload(id: string, paymentMethod: 'cash' | 'card' | 'split' = 'cash'): CheckoutPayload {
  const now = '2026-12-02T07:00:00.000Z';
  return {
    sale: { id, invoiceNumber: `TEST-${id}`, date: now, items: [{ productId: 'p', name: 'منتج اصطناعي', qty: 1, price: 150, cost: 100, lineDiscount: 0, batches: [{ batchId: 'batch', qtyFromBatch: 1, costPrice: 100, salePrice: 150, profit: 50 }] }], subtotal: 150, discount: 0, total: 150, totalCost: 100, grossProfit: 50, marginPct: 33.3, paymentMethod, cashAmount: paymentMethod === 'split' ? 60 : undefined, employee: 'test', voidedAt: null, voidReason: null, voidedBy: null },
    stockMovements: [{ id: `movement-${id}`, productId: 'p', type: 'sale', quantityChange: -1, previousQuantity: 10, newQuantity: 9, reason: 'test', referenceId: id, userId: 'test', timestamp: now }],
    auditEntries: [{ id: `audit-${id}`, userId: 'test', action: 'sale_completed', entityType: 'sale', entityId: id, beforeState: null, afterState: { test: true }, machineId: 'test', timestamp: now }],
    sources: { p: 'mobile' }, allowOversell: false,
  };
}
function snapshot() {
  return {
    sales: db.prepare('SELECT id, invoiceNumber FROM sales ORDER BY id').all(),
    items: db.prepare('SELECT saleId, productId, qty FROM sale_items ORDER BY saleId').all(),
    product: db.prepare("SELECT quantity FROM products WHERE id = 'p'").get(),
    batches: db.prepare('SELECT id, remainingQty FROM product_batches ORDER BY id').all(),
    movements: db.prepare('SELECT id FROM stock_movements ORDER BY id').all(),
    audit: db.prepare('SELECT id FROM audit_logs ORDER BY id').all(),
    cash: db.prepare('SELECT relatedId, amount FROM safe_transactions ORDER BY relatedId').all(),
    draft: db.prepare("SELECT key, value FROM settings WHERE key IN ('gx_current_cart', 'gx_invoice_discount') ORDER BY key").all(),
  };
}
beforeEach(() => {
  bridge.directory = mkdtempSync(join(tmpdir(), 'rem247-sqlite-'));
  db = initializeDatabase();
  runDataMigration(db);
  bridge.listeners.clear();
  setupIpcHandlers(db);
  db.prepare("INSERT INTO products (id, name, source, quantity) VALUES ('p', 'منتج اختبار', 'mobile', 10)").run();
  db.prepare("INSERT INTO product_batches (id, productId, costPrice, salePrice, quantity, remainingQty, purchaseDate) VALUES ('batch', 'p', 100, 150, 10, 10, '2026-12-01')").run();
  expect(call('db-sync:checkout:commit', payload('B'))).toEqual({ ok: true, saleId: 'B', alreadyCommitted: false });
  db.prepare("INSERT INTO product_batches (id, productId, costPrice, salePrice, quantity, remainingQty, purchaseDate) VALUES ('purchase-B', 'p', 100, 150, 20, 20, '2026-12-02')").run();
  db.prepare("UPDATE settings SET value = '[\"draft-A\"]' WHERE key = 'gx_current_cart'").run();
});
afterEach(() => { db.close(); rmSync(bridge.directory, { recursive: true, force: true }); });
describe('atomic Electron checkout on a temporary production-schema SQLite store', () => {
  it.each(['sale_items', 'stock_movements', 'audit_logs', 'safe_transactions'])('rolls back A at %s, preserves B and its purchase, and remains unchanged after reopen/retry', table => {
    const before = snapshot();
    db.exec(`CREATE TRIGGER fail_A BEFORE INSERT ON ${table} BEGIN SELECT RAISE(ABORT, 'synthetic SQLITE_FULL'); END`);
    const reply = call('db-sync:checkout:commit', payload('A'));
    expect(reply).toEqual({ ok: false, error: 'synthetic SQLITE_FULL' });
    expect(snapshot()).toEqual(before);
    db.close();
    db = initializeDatabase();
  runDataMigration(db);
    setupIpcHandlers(db);
    expect(snapshot()).toEqual(before);
    expect(call('db-sync:checkout:commit', payload('A')).ok).toBe(false);
    expect(snapshot()).toEqual(before);
  });
  it.each([['cash', 150], ['card', 0], ['split', 60]] as const)('commits %s exactly once across reopening', (method, cash) => {
    const sale = payload('A', method);
    expect(call('db-sync:checkout:commit', sale).ok).toBe(true);
    const after = snapshot();
    expect(after.sales).toHaveLength(2);
    expect(after.cash).toHaveLength(cash ? 2 : 1);
    if (cash) expect(after.cash).toContainEqual({ relatedId: 'A', amount: cash });
    db.close();
    db = initializeDatabase();
  runDataMigration(db);
    setupIpcHandlers(db);
    expect(call('db-sync:checkout:commit', sale)).toEqual({ ok: true, saleId: 'A', alreadyCommitted: true });
    expect(snapshot()).toEqual(after);
  });
});
