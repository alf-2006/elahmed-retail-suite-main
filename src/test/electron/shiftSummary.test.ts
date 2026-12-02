import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import { buildShiftSummaryFromDb, localDateKey, resolveCashWalletId } from '../../../electron/shiftSummary';

type Db = InstanceType<typeof Database>;

const now = new Date('2026-12-02T16:00:00.000Z');
const today = localDateKey(now);
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); });
afterEach(() => vi.useRealTimers());

function createDb(): Db {
    const db = new Database(':memory:');
    db.exec(`
        CREATE TABLE sales (
            id TEXT PRIMARY KEY,
            date TEXT NOT NULL,
            total REAL NOT NULL,
            paymentMethod TEXT NOT NULL,
            voidedAt TEXT
        );
        CREATE TABLE wallets (
            id TEXT PRIMARY KEY,
            type TEXT DEFAULT 'cash',
            isDefault INTEGER DEFAULT 0,
            createdAt TEXT
        );
        CREATE TABLE safe_transactions (
            id TEXT PRIMARY KEY,
            walletId TEXT NOT NULL,
            type TEXT NOT NULL,
            subType TEXT,
            amount REAL NOT NULL,
            createdAt TEXT
        );
        CREATE TABLE shift_closings (
            id TEXT PRIMARY KEY,
            closedAt TEXT
        );
    `);
    db.prepare("INSERT INTO wallets (id, type, isDefault, createdAt) VALUES ('drawer', 'cash', 1, '2026-01-01T00:00:00Z')").run();
    db.prepare("INSERT INTO wallets (id, type, isDefault, createdAt) VALUES ('bank', 'bank', 0, '2026-01-01T00:00:00Z')").run();
    return db;
}

function addSale(db: Db, id: string, date: string, total: number, method = 'cash', voidedAt: string | null = null) {
    db.prepare('INSERT INTO sales (id, date, total, paymentMethod, voidedAt) VALUES (?, ?, ?, ?, ?)').run(id, date, total, method, voidedAt);
}

function addTx(db: Db, id: string, walletId: string, type: string, subType: string | null, amount: number, createdAt = `${today}T10:00:00.000Z`) {
    db.prepare('INSERT INTO safe_transactions (id, walletId, type, subType, amount, createdAt) VALUES (?, ?, ?, ?, ?, ?)').run(id, walletId, type, subType, amount, createdAt);
}

describe('resolveCashWalletId', () => {
    it('prefers the default wallet', () => {
        const db = createDb();
        expect(resolveCashWalletId(db)).toBe('drawer');
    });

    it('falls back to the first cash wallet', () => {
        const db = createDb();
        db.prepare("UPDATE wallets SET isDefault = 0").run();
        expect(resolveCashWalletId(db)).toBe('drawer');
    });

    it('returns an empty string when there is no cash wallet', () => {
        const db = createDb();
        db.prepare("DELETE FROM wallets").run();
        expect(resolveCashWalletId(db)).toBe('');
    });
});

describe('buildShiftSummaryFromDb', () => {
    let db: Db;
    beforeEach(() => { db = createDb(); });

    it('counts today\'s cash sales (date-only vs ISO comparison)', () => {
        addSale(db, 's1', today, 500);
        const summary = buildShiftSummaryFromDb(db, 'u1', 500);
        expect(summary.salesCount).toBe(1);
        expect(summary.salesCash).toBe(500);
        expect(summary.expectedCash).toBe(500);
    });

    it('ignores voided sales and sales before the last close date', () => {
        addSale(db, 's1', today, 500, 'cash', `${today}T12:00:00.000Z`);
        addSale(db, 's2', '2026-01-01', 900);
        db.prepare("INSERT INTO shift_closings (id, closedAt) VALUES ('c1', ?)").run(`${today}T09:00:00.000Z`);
        const summary = buildShiftSummaryFromDb(db, 'u1', 0);
        expect(summary.salesCount).toBe(0);
        expect(summary.salesCash).toBe(0);
    });

    it('uses the exact close timestamp instead of re-counting earlier same-day sales', () => {
        const closeAt = '2026-12-02T08:00:00.000Z';
        addSale(db, 'before-close', '2026-12-02T07:59:59.000Z', 500);
        addSale(db, 'after-close', closeAt, 300);
        db.prepare("INSERT INTO shift_closings (id, closedAt) VALUES ('c1', ?)").run(closeAt);

        const summary = buildShiftSummaryFromDb(db, 'u1', 300);

        expect(summary.salesCount).toBe(1);
        expect(summary.salesCash).toBe(300);
        expect(summary.salesTotal).toBe(300);
        expect(summary.expectedCash).toBe(300);
        expect(summary.cashDifference).toBe(0);
    });

    it('subtracts drawer expenses, refunds and supplier payments', () => {
        addSale(db, 's1', today, 1000);
        addTx(db, 't1', 'drawer', 'withdrawal', 'expense', 100);
        addTx(db, 't2', 'drawer', 'withdrawal', 'sale_refund', 50);
        addTx(db, 't3', 'drawer', 'withdrawal', 'purchase_payment', 200);
        const summary = buildShiftSummaryFromDb(db, 'u1', 650);
        expect(summary.expectedCash).toBe(650);
    });

    it('ignores movements on wallets that are not the drawer', () => {
        addSale(db, 's1', today, 1000);
        addTx(db, 't1', 'bank', 'withdrawal', 'expense', 300);
        addTx(db, 't2', 'bank', 'withdrawal', 'sale_refund', 100);
        const summary = buildShiftSummaryFromDb(db, 'u1', 1000);
        expect(summary.expectedCash).toBe(1000);
    });

    it('counts manual drawer withdrawals and deposits without a subType', () => {
        addSale(db, 's1', today, 1000);
        addTx(db, 't1', 'drawer', 'withdrawal', null, 150);
        addTx(db, 't2', 'drawer', 'deposit', '', 50);
        const summary = buildShiftSummaryFromDb(db, 'u1', 900);
        expect(summary.expectedCash).toBe(900);
    });

    it('counts transfers out of and into the drawer', () => {
        addSale(db, 's1', today, 1000);
        addTx(db, 't1', 'drawer', 'transfer_out', 'transfer_out', 250);
        addTx(db, 't2', 'drawer', 'transfer_in', 'transfer_in', 100);
        const summary = buildShiftSummaryFromDb(db, 'u1', 850);
        expect(summary.expectedCash).toBe(850);
    });

    it('adds cash collections from outside the POS', () => {
        addSale(db, 's1', today, 1000);
        addTx(db, 't1', 'drawer', 'deposit', 'installment_payment', 300);
        addTx(db, 't2', 'drawer', 'deposit', 'repair_deposit', 100);
        const summary = buildShiftSummaryFromDb(db, 'u1', 1400);
        expect(summary.expectedCash).toBe(1400);
    });

    it('nets reversals against their own bucket', () => {
        addSale(db, 's1', today, 1000);
        addTx(db, 't1', 'drawer', 'withdrawal', 'expense', 400);
        addTx(db, 't2', 'drawer', 'deposit', 'expense_reversal', 100);
        addTx(db, 't3', 'drawer', 'withdrawal', 'purchase_payment', 200);
        addTx(db, 't4', 'drawer', 'deposit', 'purchase_payment_reversal', 50);
        const summary = buildShiftSummaryFromDb(db, 'u1', 550);
        expect(summary.expectedCash).toBe(550);
    });

    it('splits sales by payment method and reports the difference', () => {
        addSale(db, 's1', today, 500, 'cash');
        addSale(db, 's2', today, 300, 'card');
        addSale(db, 's3', today, 200, 'transfer');
        const summary = buildShiftSummaryFromDb(db, 'u1', 450);
        expect(summary.salesCash).toBe(500);
        expect(summary.salesCard).toBe(300);
        expect(summary.salesTransfer).toBe(200);
        expect(summary.salesTotal).toBe(1000);
        expect(summary.cashDifference).toBe(-50);
        expect(summary.shiftDate).toBe(today);
    });

    it('returns the drawer total unchanged when there is no cash wallet', () => {
        db.prepare('DELETE FROM wallets').run();
        addSale(db, 's1', today, 700);
        const summary = buildShiftSummaryFromDb(db, 'u1', 700);
        expect(summary.expectedCash).toBe(700);
    });
});
