import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import type { Sale } from '@/domain/types';

const handlers = vi.hoisted(() => new Map<string, (event: { returnValue?: unknown }, ...args: unknown[]) => void>());
vi.mock('electron', () => ({ ipcMain: { handle: vi.fn(), on: (channel: string, handler: (event: { returnValue?: unknown }, ...args: unknown[]) => void) => handlers.set(channel, handler) } }));

// Keep the Electron main module outside the renderer-only TypeScript program.
const { setupIpcHandlers } = await import('../../../electron/' + 'ipcHandlers') as {
  setupIpcHandlers: (db: InstanceType<typeof Database>) => void;
};

let db: InstanceType<typeof Database>;
const receipt = (id = 'receipt-1', invoiceNumber = 'ACC-000012'): Sale => ({
  id, invoiceNumber, date: '2026-12-02T10:00:00.000Z',
  items: [{ productId: 'charger', name: 'Charger', qty: 1, price: 180, cost: 90, lineDiscount: 0 }],
  subtotal: 180, discount: 0, total: 180, totalCost: 90, grossProfit: 90, marginPct: 50,
  paymentMethod: 'cash', employee: 'Cashier', status: 'active', voidedAt: null, voidReason: null, voidedBy: null,
});
function invoke(channel: string, ...args: unknown[]) {
  const event: { returnValue?: unknown } = {};
  const handler = handlers.get(channel);
  if (!handler) throw new Error(`Missing handler ${channel}`);
  handler(event, ...args);
  return event.returnValue;
}

beforeEach(() => {
  handlers.clear();
  db = new Database(':memory:');
  db.exec(`CREATE TABLE sales (
    id TEXT PRIMARY KEY, invoiceNumber TEXT UNIQUE NOT NULL, date TEXT NOT NULL,
    subtotal REAL, discount REAL, total REAL, totalCost REAL, grossProfit REAL, marginPct REAL,
    paymentMethod TEXT, employee TEXT, voidedAt TEXT, voidReason TEXT, voidedBy TEXT,
    cashAmount REAL, cardAmount REAL, customerId TEXT, customerName TEXT, status TEXT
  );
  CREATE TABLE sale_items (
    id TEXT PRIMARY KEY, saleId TEXT, productId TEXT, name TEXT, qty INTEGER,
    price REAL, cost REAL, lineDiscount REAL, warehouseId TEXT, batches TEXT
  );`);
  setupIpcHandlers(db);
});
afterEach(() => { vi.restoreAllMocks(); db.close(); });

describe('SQLite sale integrity boundary', () => {
  it('reads only digits after the exact active prefix across historical, future, and inactive receipts', () => {
    const insert = db.prepare('INSERT INTO sales (id, invoiceNumber, date, status) VALUES (?, ?, ?, ?)');
    const rows = [
      ['old', 'ACC-000004', '2020-01-01', 'active'],
      ['future', 'ACC-000057', '2030-01-01', 'returned'],
      ['deleted', 'ACC-000058', '2025-01-01', 'deleted'],
      ['legacy', 'INV-2026-9999', '2026-01-01', 'active'],
      ['other', 'POS-009999', '2026-01-01', 'active'],
      ['lower', 'acc-999999', '2026-01-01', 'active'],
      ['suffix', 'ACC-999999-tail', '2026-01-01', 'active'],
      ['empty', 'ACC-', '2026-01-01', 'active'],
    ];
    rows.forEach(row => insert.run(...row));
    const prepare = vi.spyOn(db, 'prepare');
    expect(invoke('db-sync:sales:invoiceHighwater', 'ACC-')).toEqual({ prefix: 'ACC-', sequence: 58 });
    expect(prepare.mock.calls).toHaveLength(1);
    expect(prepare.mock.calls[0][0]).not.toContain('sale_items');
    expect(invoke('db-sync:sales:invoiceHighwater', 'NEW-')).toEqual({ prefix: 'NEW-', sequence: 0 });
    const plan = db.prepare('EXPLAIN QUERY PLAN SELECT invoiceNumber FROM sales WHERE invoiceNumber >= ? AND invoiceNumber < ?').all('ACC-', 'ACC-\uffff') as Array<{ detail: string }>;
    expect(plan.some(row => /SEARCH.*INDEX/.test(row.detail))).toBe(true);
    expect(db.prepare('SELECT invoiceNumber FROM sales WHERE id = ?').get('future')).toEqual({ invoiceNumber: 'ACC-000057' });
  });

  it('treats prefix wildcard and regex characters literally', () => {
    const insert = db.prepare('INSERT INTO sales (id, invoiceNumber, date) VALUES (?, ?, ?)');
    insert.run('one', 'A_%-000009', '2026-01-01');
    insert.run('two', 'AXX-999999', '2026-01-01');
    expect(invoke('db-sync:sales:invoiceHighwater', 'A_%-')).toEqual({ prefix: 'A_%-', sequence: 9 });
  });

  it('returns null rather than a false zero when the source cannot be read', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    db.exec('DROP TABLE sales');
    expect(invoke('db-sync:sales:invoiceHighwater', 'ACC-')).toBeNull();
  });

  it('returns the committed receipt and reads only that header and its items', () => {
    const expected = receipt();
    const prepare = vi.spyOn(db, 'prepare');
    expect(invoke('db-sync:sales:upsert', expected)).toMatchObject(expected);
    const selectSql = prepare.mock.calls.map(([sql]) => sql).filter(sql => /SELECT \*/.test(sql));
    expect(selectSql).toHaveLength(2);
    expect(selectSql.every(sql => /WHERE (id|saleId) = \?/.test(sql))).toBe(true);
    expect(db.prepare('SELECT total FROM sales WHERE id = ?').get(expected.id)).toEqual({ total: expected.total });
  });

  it('keeps the original receipt when a new receipt collides with SQLite UNIQUE', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const original = receipt();
    invoke('db-sync:sales:upsert', original);
    expect(invoke('db-sync:sales:upsert', receipt('receipt-2'))).toBeNull();
    expect(db.prepare('SELECT id, invoiceNumber, total FROM sales ORDER BY id').all()).toEqual([
      { id: original.id, invoiceNumber: original.invoiceNumber, total: original.total },
    ]);
    expect(db.prepare('SELECT saleId FROM sale_items').all()).toEqual([{ saleId: original.id }]);
  });

  it('continues legacy returned receipt status writes without requiring nonexistent return metadata columns', () => {
    const returned = { ...receipt(), status: 'returned', returnedAt: '2026-12-02T11:00:00.000Z', returnRecordId: 'return-1' };
    expect(invoke('db-sync:sales:upsert', returned)).toMatchObject({ id: returned.id, status: 'returned' });
  });
});
