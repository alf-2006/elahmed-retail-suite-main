import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ dir: '' }));
vi.mock('electron', () => ({ app: { isPackaged: true, getPath: () => state.dir } }));
import { initializeDatabase } from '../../../electron/db';
import { runDataMigration } from '../../../electron/migration';

state.dir = mkdtempSync(join(tmpdir(), 'retail-rem244-'));
afterAll(() => rmSync(state.dir, { recursive: true, force: true }));

describe('clean SQLite shop KPI records', () => {
  it('creates no demo inventory/writeoffs and retains a documented 50,000 through migration/reopen', () => {
    let db = initializeDatabase();
    runDataMigration(db);
    for (const table of ['products', 'product_batches', 'damaged_items', 'sales']) {
      expect(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
    }
    db.prepare(`INSERT INTO damaged_items
      (id, productName, quantity, costPrice, estimatedLoss, date, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      'documented-writeoff', 'مستند اختبار اصطناعي', 1, 50_000, 50_000, '2026-10-01', '2026-10-01');
    const before = db.prepare('SELECT id, quantity, costPrice, estimatedLoss, date FROM damaged_items LIMIT 10').all();
    runDataMigration(db);
    expect(db.prepare('SELECT id, quantity, costPrice, estimatedLoss, date FROM damaged_items LIMIT 10').all()).toEqual(before);
    db.close();
    db = initializeDatabase();
    runDataMigration(db);
    expect(db.prepare('SELECT id, quantity, costPrice, estimatedLoss, date FROM damaged_items LIMIT 10').all()).toEqual(before);
    db.close();
  });
});
