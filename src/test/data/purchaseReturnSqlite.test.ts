import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
const electronMock = vi.hoisted(() => ({ dir: '', sync: new Map<string, (...args: unknown[]) => unknown>(), async: new Map<string, (...args: unknown[]) => unknown>() }));
vi.mock('electron', () => ({ app: { isPackaged: true, getPath: () => electronMock.dir }, ipcMain: { on: (channel: string, callback: (...args: unknown[]) => unknown) => electronMock.sync.set(channel, callback), handle: (channel: string, callback: (...args: unknown[]) => unknown) => electronMock.async.set(channel, callback) } }));
import { initializeDatabase } from '../../../electron/db';
import { runDataMigration } from '../../../electron/migration';
import { setupIpcHandlers } from '../../../electron/ipcHandlers';
import { createPurchaseReturn, getPurchaseReturns } from '@/data/purchaseReturnsData';
import { applyPayment, getPurchaseInvoices, deletePurchaseInvoice, recordSupplierPayment } from '@/data/purchaseInvoicesData';
import { getSuppliers } from '@/data/suppliersData';
import { generateBackupData, restoreBackupData } from '@/data/backupData';
import { createBackup, restoreBackup } from '@/lib/backupRestore';
let db: Database.Database;
let dir: string;
function bindBridge() {
  setupIpcHandlers(db);
  Object.defineProperty(window, 'electron', { configurable: true, value: { ipcRenderer: {
    sendSync: (channel: string, ...args: unknown[]) => { const event = { returnValue: undefined }; const handler = electronMock.sync.get(channel); if (!handler) throw new Error(`Missing real handler ${channel}`); handler(event, ...args); return event.returnValue; },
    invoke: async (channel: string, ...args: unknown[]) => { const handler = electronMock.async.get(channel); if (!handler) throw new Error(`Missing real handler ${channel}`); return handler({}, ...args); },
  } } });
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
}
function seed(paidAmount = 0, table: 'products' | 'accessories' = 'accessories') {
  db.prepare('INSERT INTO suppliers (id, name, balance) VALUES (?, ?, ?)').run('s', 'Supplier', 300 - paidAmount);
  db.prepare('INSERT INTO supplier_transactions (id, supplierId, supplierName, type, amount, balanceBefore, balanceAfter, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run('purchase-ledger', 's', 'Supplier', 'purchase', 300, 0, 300, '2026-12-01');
  if (paidAmount) db.prepare('INSERT INTO supplier_transactions (id, supplierId, type, amount, balanceBefore, balanceAfter) VALUES (?, ?, ?, ?, ?, ?)').run('paid-ledger', 's', 'payment', paidAmount, 300, 300 - paidAmount);
  db.prepare('INSERT INTO wallets (id, name, isDefault, createdAt) VALUES (?, ?, 1, ?)').run('w', 'Cash', '2026-12-01');
  if (table === 'products') db.prepare("INSERT INTO products (id, name, quantity, source) VALUES ('p', 'Product', 3, 'mobile')").run();
  else db.prepare("INSERT INTO accessories (id, name, quantity, inventoryType) VALUES ('p', 'Product', 3, 'mobile_accessory')").run();
  db.prepare('INSERT INTO purchase_invoices (id, invoiceNumber, supplierId, supplierName, invoiceDate, totalAmount, paidAmount, remaining, paymentMethod, createdBy, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run('i', 'PI-0001', 's', 'Supplier', '2026-12-01', 300, paidAmount, 300 - paidAmount, paidAmount ? 'cash' : 'credit', 'tester', '2026-12-01', '2026-12-01');
  db.prepare('INSERT INTO purchase_invoice_items (id, invoiceId, productId, productName, quantity, unitPrice, totalPrice, batchIds) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run('line', 'i', 'p', 'Product', 3, 100, 300, '["b"]');
  db.prepare('INSERT INTO product_batches (id, productId, quantity, remainingQty, costPrice, salePrice, purchaseDate) VALUES (?, ?, ?, ?, ?, ?, ?)').run('b', 'p', 3, 3, 100, 150, '2026-12-01');
}
const input = (quantity = 2, requestId = 'return-request') => ({ purchaseInvoiceId: 'i', items: [{ purchaseItemId: 'line', quantity }], createdBy: 'tester', requestId });
const row = (table: string) => db.prepare(`SELECT * FROM ${table}`).get() as Record<string, unknown>;
const tables = ['products', 'accessories', 'suppliers', 'wallets', 'purchase_invoices', 'purchase_invoice_items', 'product_batches', 'supplier_transactions', 'safe_transactions', 'purchase_returns'];
const snapshot = () => Object.fromEntries(tables.map(table => [table, db.prepare(`SELECT * FROM ${table} ORDER BY id`).all()]));
beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fifo-sqlite-test-'));
  electronMock.dir = dir;
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  db = initializeDatabase();
  runDataMigration(db);
  bindBridge();
});
afterEach(async () => { await new Promise(resolve => setTimeout(resolve, 30)); db.close(); fs.rmSync(dir, { recursive: true, force: true }); delete window.electron; vi.restoreAllMocks(); });
describe('purchase returns with actual SQLite and production IPC handlers', () => {
  it.each(['accessories', 'products'] as const)('300 minus 200 then payment 100 closes persisted invoice, stock and ledger (%s)', async table => {
    seed(0, table);
    await createPurchaseReturn(input());
    expect(row(table).quantity).toBe(1);
    expect(row('product_batches').remainingQty).toBe(1);
    expect(row('purchase_invoices').remaining).toBe(100);
    expect(getPurchaseInvoices()[0].remaining).toBe(100);
    expect(() => applyPayment('i', 101)).toThrow();
    applyPayment('i', 100);
    expect(row('purchase_invoices')).toMatchObject({ remaining: 0, paidAmount: 100, status: 'paid' });
    expect(row('suppliers').balance).toBe(0);
    expect((db.prepare("SELECT SUM(CASE WHEN type = 'purchase' THEN amount ELSE -amount END) AS balance FROM supplier_transactions").get() as { balance: number }).balance).toBe(0);
    expect(() => deletePurchaseInvoice('i')).toThrow();
    expect(() => db.prepare("DELETE FROM purchase_invoices WHERE id = 'i'").run()).toThrow();
    db.close(); db = new Database(path.join(dir, 'retail_prod.sqlite')); db.pragma('foreign_keys = ON'); bindBridge();
    expect(getPurchaseReturns()).toHaveLength(1);
    expect(getPurchaseInvoices()[0]).toMatchObject({ remaining: 0, status: 'paid' });
    expect(getSuppliers()[0].balance).toBe(0);
    expect(db.prepare('PRAGMA integrity_check').pluck().get()).toBe('ok');
  });
  it('a second real SQLite connection uses fresh return records and the same token is idempotent', async () => {
    seed();
    const first = await createPurchaseReturn(input(1, 'first'));
    const connection = db;
    db = new Database(path.join(dir, 'retail_prod.sqlite')); db.pragma('foreign_keys = ON'); bindBridge();
    await createPurchaseReturn(input(1, 'second'));
    await createPurchaseReturn(input(1, 'first'));
    expect(db.prepare('SELECT COUNT(*) FROM purchase_returns').pluck().get()).toBe(2);
    expect(row('purchase_invoices').remaining).toBe(100);
    expect(row('suppliers').balance).toBe(100);
    expect(row('accessories').quantity).toBe(1);
    expect((connection.prepare('SELECT id FROM purchase_returns WHERE id = ?').get(first.id) as { id: string }).id).toBe(first.id);
    await expect(createPurchaseReturn(input(2, 'first'))).rejects.toThrow('مرتجع مختلف');
    connection.close();
  });
  it('opening an old database reconciles return-adjusted due without deducting supplier balance twice', async () => {
    seed(); await createPurchaseReturn(input());
    db.prepare("UPDATE purchase_invoices SET remaining = 300 WHERE id = 'i'").run();
    bindBridge();
    expect(row('purchase_invoices').remaining).toBe(100);
    expect(row('suppliers').balance).toBe(100);
  });
  it('records a 200 cash refund with the real safe ledger and retry cannot duplicate it', async () => {
    seed(200);
    const record = await createPurchaseReturn(input(3));
    expect(record).toMatchObject({ supplierDebtReduction: 100, cashRefund: 200 });
    expect(row('safe_transactions')).toMatchObject({ amount: 200, type: 'deposit', relatedId: record.id, subType: 'purchase_return_refund' });
    await createPurchaseReturn(input(3));
    expect(db.prepare('SELECT COUNT(*) FROM safe_transactions').pluck().get()).toBe(1);
    expect(db.prepare('SELECT COUNT(*) FROM purchase_returns').pluck().get()).toBe(1);
    expect(row('accessories').quantity).toBe(0);
  });
  it.each(['purchase_returns', 'purchase_invoices', 'product_batches', 'accessories', 'suppliers', 'supplier_transactions', 'safe_transactions'])('a real SQLite failing write at %s rolls every leg back', async table => {
    seed(200);
    const before = snapshot();
    const operation = ['purchase_returns', 'supplier_transactions', 'safe_transactions'].includes(table) ? 'INSERT' : 'UPDATE';
    db.exec(`CREATE TRIGGER injected_failure BEFORE ${operation} ON ${table} BEGIN SELECT RAISE(ABORT, 'disk write failure'); END`);
    await expect(createPurchaseReturn(input(3))).rejects.toThrow('disk write failure');
    expect(snapshot()).toEqual(before);
    db.close(); db = new Database(path.join(dir, 'retail_prod.sqlite')); db.pragma('foreign_keys = ON');
    expect(snapshot()).toEqual(before);
  });
  it('supplier allocation pays only net debt after the return', async () => {
    seed(); await createPurchaseReturn(input());
    const result = recordSupplierPayment({ supplierId: 's', supplierName: 'Supplier', amount: 100, createdBy: 'tester' });
    expect(result).toMatchObject({ allocatedToInvoices: 100, openingBalancePaid: 0 });
    expect(row('purchase_invoices').remaining).toBe(0); expect(row('suppliers').balance).toBe(0);
  });
  it('rejects a second return after original batch capacity is exhausted', async () => {
    seed(); await createPurchaseReturn(input());
    await expect(createPurchaseReturn(input(2, 'second'))).rejects.toThrow('الكمية المتاحة');
    expect(db.prepare('SELECT COUNT(*) FROM purchase_returns').pluck().get()).toBe(1);
  });
  it('real native backup round-trip retains linked returns, stock, supplier and safe transactions', async () => {
    seed(200); await createPurchaseReturn(input(3));
    const before = snapshot();
    const backup = generateBackupData();
    expect(JSON.parse(JSON.parse(backup).purchaseReturnData).tables.purchase_returns).toHaveLength(1);
    db.close();
    db = new Database(':memory:');
    // Restore into a fresh database with the actual schema, not a mocked object.
    const restoreDir = fs.mkdtempSync(path.join(dir, 'restore-'));
    electronMock.dir = restoreDir; db.close(); db = initializeDatabase(); runDataMigration(db); bindBridge();
    expect(restoreBackupData(backup)).toBe(true);
    expect(snapshot()).toEqual(before);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1);
  });
  it('manifest backup uses real SQLite rows and incomplete restore is rejected without changes', async () => {
    seed(); await createPurchaseReturn(input());
    const before = snapshot();
    const backup = await createBackup({ partial: true });
    expect((backup.purchaseReturnData as { tables: { purchase_returns: unknown[] } }).tables.purchase_returns).toHaveLength(1);
    const restored = await restoreBackup(backup);
    expect(restored.success).toBe(true); expect(snapshot()).toEqual(before);
    const invalid = JSON.parse(JSON.stringify(backup)); delete invalid.purchaseReturnData.tables.safe_transactions;
    const result = await restoreBackup(invalid);
    expect(result.success).toBe(false); expect(snapshot()).toEqual(before);
  });
});
