// ============================================================
// ELAHMED RETAIL OS — Electron shift summary
//
// ملخص إقفال الوردية في Electron كان بيحسب النقد من فواتير الكاش بس:
// - مقارنة `date >= lastClosedAt` بين تاريخ مخزّن كـ YYYY-MM-DD وطابع زمني ISO
//   كانت بتستبعد مبيعات نفس اليوم، فالوردية تطلع بصفر مبيعات.
// - حركات الدرج اليدوية (سحب/إيداع على محفظة الكاش بدون نوع فرعي) والتحويلات
//   بين المحافظ كانت متجاهلة تمامًا.
// - مصروفات/مرتجعات من محافظ تانية (بنك مثلًا) كانت بتتخصم من الدرج رغم إنها
//   مش خرجت منه.
//
// الحساب هنا بيعتمد على محفظة الدرج الافتراضية بس، وبيطابق قواعد
// computeShiftCashMovements في الواجهة.
// ============================================================

import type Database from 'better-sqlite3';

export interface ShiftSummary {
  shiftDate: string;
  closedAt: string;
  closedBy: string;
  salesCount: number;
  salesCash: number;
  salesCard: number;
  salesTransfer: number;
  salesTotal: number;
  expectedCash: number;
  actualCash: number;
  cashDifference: number;
  notes?: string;
}

type Db = Database.Database;

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** محفظة الدرج: الافتراضية، وإلا أول محفظة من نوع cash. */
export function resolveCashWalletId(db: Db): string {
  const preferred = db
    .prepare("SELECT id FROM wallets WHERE isDefault = 1 ORDER BY createdAt ASC LIMIT 1")
    .get() as { id?: string } | undefined;
  if (preferred?.id) return String(preferred.id);
  const fallback = db
    .prepare("SELECT id FROM wallets WHERE type = 'cash' ORDER BY createdAt ASC LIMIT 1")
    .get() as { id?: string } | undefined;
  return fallback?.id ? String(fallback.id) : '';
}

const CASH_OUT_SUBTYPES = [
  'expense',
  'expense_adjust',
  'salary_payment',
  'employee_advance',
  'purchase_payment',
  'sale_refund',
  'sale_void',
  'repair_adjustment',
];
const CASH_IN_SUBTYPES = [
  'installment_payment',
  'installment_down_payment',
  'repair_deposit',
  'repair_payment',
  'other_revenue',
  'transfer_commission',
];

function placeholders(values: readonly string[]): string {
  return values.map(() => '?').join(', ');
}

function normalizeTimestamp(value: string | undefined, fallback: Date): string {
  const text = String(value ?? '').trim();
  if (!text) return fallback.toISOString();
  return text.includes('T') ? text : `${text}T00:00:00.000Z`;
}

function localDayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function sqliteTimestamp(column: string): string {
  return `CASE WHEN instr(${column}, 'T') > 0 THEN ${column} ELSE ${column} || 'T00:00:00.000Z' END`;
}

export function buildShiftSummaryFromDb(
  db: Db,
  closedBy: string,
  actualCash: number,
  notes?: string,
): ShiftSummary {
  const now = new Date();
  const todayKey = localDateKey(now);
  const closedAt = now.toISOString();
  const dayStart = localDayStart(now);
  const lastClose = db
    .prepare('SELECT closedAt FROM shift_closings ORDER BY closedAt DESC LIMIT 1')
    .get() as { closedAt?: string } | undefined;
  // Keep the event timestamp so a new shift cannot re-count earlier sales
  // from the same Cairo calendar day. Date-only legacy rows are treated as
  // local-day midnight-compatible records by the SQL expression below.
  const fromTimestamp = normalizeTimestamp(lastClose?.closedAt, dayStart);

  const summary = db
    .prepare(
      `SELECT
        COUNT(*) as salesCount,
        COALESCE(SUM(CASE WHEN paymentMethod = 'cash' THEN total ELSE 0 END), 0) as salesCash,
        COALESCE(SUM(CASE WHEN paymentMethod = 'card' THEN total ELSE 0 END), 0) as salesCard,
        COALESCE(SUM(CASE WHEN paymentMethod NOT IN ('cash', 'card') THEN total ELSE 0 END), 0) as salesTransfer,
        COALESCE(SUM(total), 0) as salesTotal
      FROM sales
      WHERE voidedAt IS NULL AND ${sqliteTimestamp('date')} >= ? AND ${sqliteTimestamp('date')} < ?`,
    )
    .get(fromTimestamp, closedAt) as Record<string, unknown>;

  const salesCash = Number(summary.salesCash ?? 0);
  const salesCard = Number(summary.salesCard ?? 0);
  const salesTransfer = Number(summary.salesTransfer ?? 0);
  const salesTotal = Number(summary.salesTotal ?? salesCash + salesCard + salesTransfer);

  const cashWalletId = resolveCashWalletId(db);
  let cashOut = 0;
  let cashIn = 0;

  if (cashWalletId) {
    const row = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN type = 'withdrawal' AND subType IN (${placeholders(CASH_OUT_SUBTYPES)})
            THEN amount ELSE 0 END), 0) AS outSubtypes,
          COALESCE(SUM(CASE WHEN type = 'deposit' AND subType IN (${placeholders(CASH_IN_SUBTYPES)})
            THEN amount ELSE 0 END), 0) AS inSubtypes,
          COALESCE(SUM(CASE WHEN type = 'deposit' AND subType IN ('expense_reversal', 'expense_adjust', 'purchase_payment_reversal')
            THEN amount ELSE 0 END), 0) AS cashBack,
          COALESCE(SUM(CASE WHEN type = 'withdrawal' AND subType IN ('other_revenue_reversal', 'other_revenue_adjust', 'repair_ticket_deleted', 'installment_contract_deleted')
            THEN amount ELSE 0 END), 0) AS inReversed,
          COALESCE(SUM(CASE WHEN type = 'withdrawal' AND (subType IS NULL OR subType = '' OR subType = 'withdrawal')
            THEN amount ELSE 0 END), 0) AS manualWithdrawals,
          COALESCE(SUM(CASE WHEN type = 'deposit' AND (subType IS NULL OR subType = '' OR subType = 'deposit')
            THEN amount ELSE 0 END), 0) AS manualDeposits,
          COALESCE(SUM(CASE WHEN type = 'transfer_out' OR subType = 'transfer_out' THEN amount ELSE 0 END), 0) AS transfersOut,
          COALESCE(SUM(CASE WHEN type = 'transfer_in' OR subType = 'transfer_in' THEN amount ELSE 0 END), 0) AS transfersIn
        FROM safe_transactions
        WHERE walletId = ? AND ${sqliteTimestamp('createdAt')} >= ? AND ${sqliteTimestamp('createdAt')} < ?`,
      )
      .get(...CASH_OUT_SUBTYPES, ...CASH_IN_SUBTYPES, cashWalletId, fromTimestamp, closedAt) as Record<string, unknown>;

    cashOut =
      Number(row.outSubtypes ?? 0) +
      Number(row.manualWithdrawals ?? 0) +
      Number(row.transfersOut ?? 0);
    cashIn =
      Number(row.inSubtypes ?? 0) +
      Number(row.manualDeposits ?? 0) +
      Number(row.transfersIn ?? 0) +
      Number(row.cashBack ?? 0) -
      Number(row.inReversed ?? 0);
  }

  const expectedCash = salesCash + cashIn - cashOut;

  return {
    shiftDate: todayKey,
    closedAt,
    closedBy,
    salesCount: Number(summary.salesCount ?? 0),
    salesCash,
    salesCard,
    salesTransfer,
    salesTotal,
    expectedCash,
    actualCash,
    cashDifference: actualCash - expectedCash,
    notes,
  };
}
