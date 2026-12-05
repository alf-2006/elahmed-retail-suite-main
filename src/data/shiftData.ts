// ============================================================
// Shift Closing Data Layer
// ============================================================

import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';
import { getAllSales } from '@/repositories/saleRepository';
import type { WalletTransaction } from '@/data/walletsData';
import { MAX_MONEY_AMOUNT } from '@/domain/money';
import { toLocalDateKey } from '@/domain/dateKeys';

const KEY = STORAGE_KEYS.SHIFT_CLOSINGS;

export interface ShiftClosing {
  id: string;
  shiftDate: string;
  closedAt: string;
  closedBy: string;
  salesCount: number;
  salesCash: number;
  salesCard: number;
  salesTransfer: number;
  salesTotal: number;
  /** رصيد الدرج عند بداية الوردية (فكة/عهدة). */
  openingCash?: number;
  expectedCash: number;
  actualCash: number;
  cashDifference: number;
  notes?: string;
  createdAt: string;
}

export interface ShiftSummary {
  salesCount: number;
  salesCash: number;
  salesCard: number;
  salesTransfer: number;
  salesTotal: number;
  expectedCash: number;
}

interface ShiftClosingRow {
  id?: string;
  shiftDate?: string;
  closedAt?: string;
  closedBy?: string;
  salesCount?: number | null;
  salesCash?: number | null;
  salesCard?: number | null;
  salesTransfer?: number | null;
  salesTotal?: number | null;
  openingCash?: number | null;
  expectedCash?: number | null;
  actualCash?: number | null;
  cashDifference?: number | null;
  notes?: string | null;
  createdAt?: string | null;
}

let closingsCache: ShiftClosing[] | null = null;

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeShiftClosing(row: ShiftClosingRow): ShiftClosing {
  const closedAt = String(row.closedAt ?? new Date().toISOString());
  return {
    id: String(row.id ?? crypto.randomUUID()),
    shiftDate: String(row.shiftDate ?? closedAt.slice(0, 10)),
    closedAt,
    closedBy: String(row.closedBy ?? 'system'),
    salesCount: Math.max(0, Math.round(toNumber(row.salesCount))),
    salesCash: toNumber(row.salesCash),
    salesCard: toNumber(row.salesCard),
    salesTransfer: toNumber(row.salesTransfer),
    salesTotal: toNumber(row.salesTotal),
    openingCash: toNumber(row.openingCash),
    expectedCash: toNumber(row.expectedCash),
    actualCash: toNumber(row.actualCash),
    cashDifference: toNumber(row.cashDifference),
    notes: row.notes ? String(row.notes).slice(0, SHIFT_CLOSING_NOTES_MAX) : undefined,
    createdAt: String(row.createdAt ?? closedAt),
  };
}

function sortClosings(closings: ShiftClosing[]): ShiftClosing[] {
  return [...closings].sort((left, right) => right.closedAt.localeCompare(left.closedAt) || right.id.localeCompare(left.id));
}

function setClosingsState(closings: ShiftClosing[]): void {
  closingsCache = sortClosings(closings.map(normalizeShiftClosing));
}

function loadLocalClosings(): ShiftClosing[] {
  const saved = getStorageItem<ShiftClosing[]>(KEY, []);
  return sortClosings((Array.isArray(saved) ? saved : []).map(normalizeShiftClosing));
}

function refreshElectronClosings(): ShiftClosing[] {
  const rows = readElectronSync<ShiftClosingRow[]>('db-sync:shift_closings:get', []);
  const rowsArray = Array.isArray(rows) ? rows : [];
  setClosingsState(rowsArray.map(normalizeShiftClosing));
  return closingsCache ?? [];
}

export function getShiftClosings(): ShiftClosing[] {
  if (hasElectronIpc()) {
    if (closingsCache) return closingsCache;
    return refreshElectronClosings();
  }

  const closings = loadLocalClosings();
  setClosingsState(closings);
  return closingsCache ?? [];
}

export function addShiftClosing(data: Omit<ShiftClosing, 'id' | 'createdAt'>): ShiftClosing {
  const closeError = validateShiftClose(data.actualCash, data.cashDifference, data.notes);
  if (closeError) throw new Error(closeError);
  if (hasElectronIpc()) {
    const saved = callElectronSync<ShiftClosingRow>('db-sync:shift_closings:add', data);
    const closing = normalizeShiftClosing(saved ?? { ...data, id: crypto.randomUUID(), createdAt: new Date().toISOString() });
    const closings = refreshElectronClosings();
    emitDataChange(KEY);
    return closings.find((item) => item.id === closing.id) ?? closing;
  }

  const entry = normalizeShiftClosing({
    ...data,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
  const closings = [...getShiftClosings(), entry];
  setStorageItem(KEY, closings);
  setClosingsState(closings);
  emitDataChange(KEY);
  return entry;
}

export function getLastShiftClosing(): ShiftClosing | null {
  const all = getShiftClosings();
  return all.length > 0 ? all[0] : null;
}

export function buildShiftSummary(closedBy: string, actualCash: number, notes?: string, openingCash = 0): Omit<ShiftClosing, 'id' | 'createdAt'> {
  const safeOpeningCash = Number.isFinite(Number(openingCash)) ? Math.max(0, Number(openingCash)) : 0;
  if (hasElectronIpc()) {
    const summary = callElectronSync<Omit<ShiftClosing, 'id' | 'createdAt'>>(
      'db-sync:shift_closings:buildSummary',
      closedBy,
      actualCash,
      notes,
    );
    if (summary) {
      // ملخص Electron لا يعرف عهدة البداية؛ نضيفها هنا حتى يطابق رصيد الدرج.
      const expectedCash = Number(summary.expectedCash || 0) + safeOpeningCash;
      return {
        ...summary,
        openingCash: safeOpeningCash,
        expectedCash,
        cashDifference: actualCash - expectedCash,
      };
    }
  }

  const now = new Date();
  const closedAt = now.toISOString();
  const today = toLocalDateKey(now);
  const lastClose = getLastShiftClosing();
  const lastClosedAt = lastClose?.closedAt ?? new Date(`${today}T00:00:00`).toISOString();
  // Adjacent shifts use [lastClosedAt, closedAt): an event exactly at the
  // cutoff belongs to the next shift, never both (or neither).
  const currentSales = getAllSales().filter((sale) => !sale.voidedAt && sale.status !== 'deleted' && sale.date >= lastClosedAt && sale.date < closedAt);

  let salesCash = 0;
  let salesCard = 0;
  let salesTransfer = 0;

  currentSales.forEach((sale) => {
    if (sale.paymentMethod === 'cash') salesCash += sale.total;
    else if (sale.paymentMethod === 'card') salesCard += sale.total;
    else if (sale.paymentMethod === 'split') {
      // Split payments store their cash/card breakdown on the sale.
      const cash = sale.cashAmount ?? 0;
      const card = sale.cardAmount ?? Math.max(0, sale.total - cash);
      salesCash += cash;
      salesCard += card;
    } else if (sale.paymentMethod === 'credit') {
      // البيع الآجل دين عميل وليس نقدًا محصلًا في هذه الوردية.
    } else salesTransfer += sale.total;
  });

  const salesTotal = salesCash + salesCard + salesTransfer;

  // Cash that left the drawer (expenses, salaries, advances, supplier payments,
  // sale refunds/voids) must be subtracted from the expected balance, and cash
  // collected outside the POS (installments, repair deposits/payments, other
  // revenue) must be added back.
  const cash = shiftCashMovements(lastClosedAt, closedAt);
  // فلوس بداية الوردية موجودة في الدرج أصلاً؛ بدون إضافتها العجز يظهر
  // دائماً بقيمة العهدة حتى لو الحساب مضبوط.
  const expectedCash = safeOpeningCash + salesCash - cash.cashOut + cash.cashIn;

  return {
    shiftDate: today,
    closedAt,
    closedBy,
    salesCount: currentSales.length,
    salesCash,
    salesCard,
    salesTransfer,
    salesTotal,
    openingCash: safeOpeningCash,
    expectedCash,
    actualCash,
    cashDifference: actualCash - expectedCash,
    notes,
  };
}

export interface ShiftCashMovements {
  /** مصروفات ورواتب وسلف خرجت من الدرج. */
  expenses: number;
  /** مرتجعات وإلغاء فواتير نقدية. */
  refunds: number;
  /** سداد موردين نقدًا. */
  supplierPayments: number;
  /** إجمالي النقد الخارج من الدرج. */
  cashOut: number;
  /** تحصيلات نقدية خارج نقطة البيع (أقساط، عربون/متبقي صيانة، إيرادات أخرى، عكس مصروف). */
  cashIn: number;
  /** تحويلات نقدية خارجة من درج الكاش لمحفظة أخرى. */
  transfersOut: number;
  /** تحويلات داخلة لدرج الكاش من محفظة أخرى. */
  transfersIn: number;
}

/** أنواع الحركات اللي بتزوّد/تنقّص النقد في الدرج، مع مراعاة العكس والإلغاء. */
const CASH_OUT_SUBTYPES = new Set(['expense', 'expense_adjust', 'salary_payment', 'employee_advance', 'purchase_payment', 'sale_refund', 'sale_void', 'repair_adjustment']);
const CASH_IN_SUBTYPES = new Set(['installment_payment', 'installment_down_payment', 'repair_deposit', 'repair_payment', 'other_revenue', 'transfer_commission']);

/**
 * الحركات العكسية بتتخصم من نفس بندها بدل ما تتضاف لبند تاني:
 * عكس مصروف بيتخصم من المصروفات، عكس سداد مورد من سداد الموردين، عكس إيراد
 * وعكس عربون صيانة وحذف عقد أقساط بيتخصموا من التحصيلات. غير كده كان
 * عكس مصروف بقيمة كبيرة بيظهر كـ«تحصيلات نقدية» ويلخبط رصيد الدرج.
 */
export interface ShiftCashOptions {
  /** معرف محفظة الكاش (الدرج) لحساب أثر التحويلات بين المحافظ. */
  cashWalletId?: string;
  /** Exclusive cutoff matching the persisted closing timestamp. */
  until?: string;
}

export function computeShiftCashMovements(
  rows: Array<Pick<WalletTransaction, 'type' | 'subType' | 'amount' | 'date'> & { walletId?: string }>,
  since: string,
  options: ShiftCashOptions = {},
): ShiftCashMovements {
  let expenses = 0;
  let refunds = 0;
  let supplierPayments = 0;
  let cashIn = 0;
  let transfersOut = 0;
  let transfersIn = 0;
  const cashWalletId = options.cashWalletId ?? '';
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const date = String(row.date ?? '');
    if (date < since || (options.until && date >= options.until)) continue;
    const amount = toNumber(row.amount);
    const subType = String(row.subType ?? '');
    // سحب/إيداع يدوي على محفظة الدرج نفسها (بدون نوع فرعي) لازم يظهر في الوردية
    const onCashWallet = !!cashWalletId && row.walletId === cashWalletId;
    if (row.type === 'withdrawal' && (subType === '' || subType === 'withdrawal') && onCashWallet) {
      expenses += amount;
    } else if (row.type === 'deposit' && (subType === '' || subType === 'deposit') && onCashWallet) {
      cashIn += amount;
    } else if (row.type === 'withdrawal' && CASH_OUT_SUBTYPES.has(subType)) {
      if (subType === 'sale_refund' || subType === 'sale_void' || subType === 'repair_adjustment') refunds += amount;
      else if (subType === 'purchase_payment') supplierPayments += amount;
      else expenses += amount;
    } else if (row.type === 'deposit' && CASH_IN_SUBTYPES.has(subType)) {
      cashIn += amount;
    } else if (row.type === 'deposit' && subType === 'expense_reversal') {
      expenses -= amount;
    } else if (row.type === 'deposit' && subType === 'expense_adjust') {
      // تعديل مصروف لقيمة أقل بيرجع الفرق للدرج، فبيتخصم من المصروفات.
      expenses -= amount;
    } else if (row.type === 'withdrawal' && subType === 'expense_adjust') {
      // تعديل مصروف لقيمة أعلى بيسحب الفرق من الدرج.
      expenses += amount;
    } else if (row.type === 'deposit' && subType === 'purchase_payment_reversal') {
      supplierPayments -= amount;
    } else if (row.type === 'withdrawal' && subType === 'other_revenue_reversal') {
      cashIn -= amount;
    } else if (row.type === 'deposit' && subType === 'other_revenue_adjust') {
      cashIn += amount;
    } else if (row.type === 'withdrawal' && subType === 'other_revenue_adjust') {
      cashIn -= amount;
    } else if (row.type === 'withdrawal' && subType === 'repair_ticket_deleted') {
      cashIn -= amount;
    } else if (row.type === 'withdrawal' && subType === 'installment_contract_deleted') {
      cashIn -= amount;
    } else if (
      cashWalletId && row.walletId === cashWalletId &&
      ((row.type === 'withdrawal' && subType === 'transfer_out') || row.type === 'transfer_out')
    ) {
      transfersOut += amount;
    } else if (
      cashWalletId && row.walletId === cashWalletId &&
      ((row.type === 'deposit' && subType === 'transfer_in') || row.type === 'transfer_in')
    ) {
      transfersIn += amount;
    }
  }
  return {
    expenses,
    refunds,
    supplierPayments,
    cashIn: cashIn + transfersIn,
    transfersOut,
    transfersIn,
    cashOut: expenses + refunds + supplierPayments + transfersOut,
  };
}

/** معرف محفظة الدرج النقدي من تخزين المتصفح (Electron بيستخدم قاعدة بيانات منفصلة). */
function localCashWalletId(): string {
  if (hasElectronIpc()) return '';
  try {
    const wallets = getStorageItem<Array<{ id?: string; isDefault?: boolean }>>(STORAGE_KEYS.WALLETS, []);
    const target = wallets.find((wallet) => wallet?.isDefault) ?? wallets[0];
    return target?.id ?? '';
  } catch {
    return '';
  }
}

/** حركات النقد الفعلية بعد آخر إقفال، مفصلة حسب النوع. */
export function shiftCashMovements(since: string, until?: string): ShiftCashMovements {
  const rows = getStorageItem<WalletTransaction[]>(STORAGE_KEYS.WALLET_TRANSACTIONS, []);
  if (!Array.isArray(rows)) {
    return { expenses: 0, refunds: 0, supplierPayments: 0, cashIn: 0, transfersOut: 0, transfersIn: 0, cashOut: 0 };
  }
  return computeShiftCashMovements(rows, since, { cashWalletId: localCashWalletId(), until });
}

/** صافي المصروفات النقدية (مصروفات + رواتب + سلف - عكس مصروف) بعد آخر إقفال. */
export function shiftCashExpenses(since: string): number {
  return shiftCashMovements(since).expenses;
}

/**
 * إقفال وردية برصيد سالب (مستحيل فيزيائيًا) كان بيتقبل، وكمان عجز/زيادة
 * الصندوق كان بيتسجل بدون أي ملاحظة توضح السبب. بيرجع رسالة الخطأ أو null.
 */
export const SHIFT_CLOSING_NOTES_MAX = 500;
export function validateShiftClose(actualCash: number, cashDifference: number, notes?: string): string | null {
  if (String(notes ?? '').length > SHIFT_CLOSING_NOTES_MAX) {
    return `ملاحظات إقفال الوردية لا يمكن أن تتجاوز ${SHIFT_CLOSING_NOTES_MAX} حرف`;
  }
  if (!Number.isFinite(actualCash) || actualCash < 0) {
    return 'الرصيد الفعلي في الصندوق لا يمكن أن يكون سالبًا';
  }
  if (actualCash > MAX_MONEY_AMOUNT) {
    return `الرصيد الفعلي لا يمكن أن يتجاوز ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م`;
  }

  if (Math.abs(cashDifference) > 0.01 && !String(notes ?? '').trim()) {
    return 'اكتب ملاحظة توضح سبب فرق الصندوق قبل الإقفال';
  }

  return null;
}
