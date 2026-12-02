import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addShiftClosing, buildShiftSummary, getShiftClosings } from '@/data/shiftData';
import { deposit, getTransactions } from '@/data/walletsData';
import Database from 'better-sqlite3';
import { buildShiftSummaryFromDb } from '../../../electron/shiftSummary';

const start = '2026-12-02T08:00:00.000Z';
const boundary = '2026-12-02T09:00:00.000Z';
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(start);
  localStorage.setItem('gx_wallets', JSON.stringify([
    { id: 'drawer', name: 'الصندوق', isDefault: true, createdAt: start },
    { id: 'bank', name: 'البنك', isDefault: false, createdAt: start },
  ]));
  localStorage.setItem('gx_wallet_transactions', '[]');
  localStorage.setItem('gx_sales_v2', '[]');
  addShiftClosing({ ...buildShiftSummary('tester', 0), closedAt: start });
});
afterEach(() => vi.useRealTimers());

describe('F23 drawer deposits are reconciled exactly once', () => {
  it('persists a real 5000 drawer deposit, ignores bank deposit and does not re-count after close', async () => {
    localStorage.setItem('gx_sales_v2', JSON.stringify([{
      id: 'f23-base', invoiceNumber: 'F23-BASE', date: '2026-12-02T08:01:00.000Z', items: [],
      subtotal: 1550, discount: 0, total: 1550, totalCost: 0, grossProfit: 1550, marginPct: 100,
      paymentMethod: 'cash', employee: 'tester', status: 'active', voidedAt: null,
    }]));
    vi.setSystemTime('2026-12-02T08:30:00.000Z');
    expect(buildShiftSummary('tester', 1550).expectedCash).toBe(1550);
    await deposit('drawer', 5000, 'إيداع درج');
    await deposit('bank', 5000, 'إيداع بنك');
    expect((await getTransactions('drawer'))[0]).toMatchObject({ type: 'deposit', subType: 'deposit', amount: 5000 });
    vi.setSystemTime(boundary);
    const preview = buildShiftSummary('tester', 6550);
    expect(preview.expectedCash).toBe(6550);
    expect(preview.cashDifference).toBe(0);
    const closing = addShiftClosing(preview);
    expect(getShiftClosings().find(c => c.id === closing.id)).toMatchObject({ salesCash: 1550, expectedCash: 6550, actualCash: 6550, cashDifference: 0 });
    vi.setSystemTime('2026-12-02T09:01:00.000Z');
    expect(buildShiftSummary('tester', 0).expectedCash).toBe(0);
  });

  it.each([-1, 0, 1])('assigns deposit at cutoff %+d ms to exactly one adjacent shift', async offset => {
    vi.setSystemTime(new Date(Date.parse(boundary) + offset));
    await deposit('drawer', 5000, 'إيداع حد الوردية');
    vi.setSystemTime(boundary);
    const first = buildShiftSummary('tester', offset < 0 ? 5000 : 0);
    expect(first.expectedCash).toBe(offset < 0 ? 5000 : 0);
    addShiftClosing(first);
    vi.setSystemTime('2026-12-02T09:00:00.002Z');
    const second = buildShiftSummary('tester', offset < 0 ? 0 : 5000);
    expect(second.expectedCash).toBe(offset < 0 ? 0 : 5000);
    expect(first.expectedCash + second.expectedCash).toBe(5000);
  });

  it.each([-1, 0, 1])('SQLite assigns deposit at cutoff %+d ms to exactly one adjacent shift', offset => {
    const db = new Database(':memory:');
    try {
      db.exec(`CREATE TABLE sales (id TEXT, date TEXT, total REAL, paymentMethod TEXT, voidedAt TEXT);
        CREATE TABLE wallets (id TEXT, type TEXT, isDefault INTEGER, createdAt TEXT);
        CREATE TABLE safe_transactions (id TEXT, walletId TEXT, type TEXT, subType TEXT, amount REAL, createdAt TEXT);
        CREATE TABLE shift_closings (id TEXT, closedAt TEXT);
        INSERT INTO wallets VALUES ('drawer', 'cash', 1, '${start}');
        INSERT INTO wallets VALUES ('bank', 'bank', 0, '${start}');
        INSERT INTO shift_closings VALUES ('start', '${start}');`);
      const at = new Date(Date.parse(boundary) + offset).toISOString();
      const insert = db.prepare('INSERT INTO safe_transactions VALUES (?, ?, ?, ?, ?, ?)');
      insert.run('drawer-deposit', 'drawer', 'deposit', 'deposit', 5000, at);
      insert.run('bank-deposit', 'bank', 'deposit', 'deposit', 5000, at);
      vi.setSystemTime(boundary);
      const first = buildShiftSummaryFromDb(db, 'tester', offset < 0 ? 5000 : 0);
      expect(first.expectedCash).toBe(offset < 0 ? 5000 : 0);
      db.prepare('INSERT INTO shift_closings VALUES (?, ?)').run('close', first.closedAt);
      vi.setSystemTime('2026-12-02T09:00:00.002Z');
      const second = buildShiftSummaryFromDb(db, 'tester', offset < 0 ? 0 : 5000);
      expect(second.expectedCash).toBe(offset < 0 ? 0 : 5000);
      expect(first.expectedCash + second.expectedCash).toBe(5000);
    } finally { db.close(); }
  });
});
