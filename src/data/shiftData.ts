// ============================================================
// Shift Closing Data Layer
// ============================================================

import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';
import { getAllSales } from '@/repositories/saleRepository';
import type { WalletTransaction } from '@/data/walletsData';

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
    expectedCash: toNumber(row.expectedCash),
    actualCash: toNumber(row.actualCash),
    cashDifference: toNumber(row.cashDifference),
    notes: row.notes ? String(row.notes) : undefined,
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

export function buildShiftSummary(closedBy: string, actualCash: number, notes?: string): Omit<ShiftClosing, 'id' | 'createdAt'> {
  if (hasElectronIpc()) {
    const summary = callElectronSync<Omit<ShiftClosing, 'id' | 'createdAt'>>(
      'db-sync:shift_closings:buildSummary',
      closedBy,
      actualCash,
      notes,
    );
    if (summary) return summary;
  }

  const today = new Date().toISOString().slice(0, 10);
  const lastClose = getLastShiftClosing();
  const lastClosedAt = lastClose?.closedAt ?? new Date(`${today}T00:00:00`).toISOString();
  const currentSales = getAllSales().filter((sale) => !sale.voidedAt && sale.status !== 'deleted' && sale.date >= lastClosedAt);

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
    } else salesTransfer += sale.total;
  });

  const salesTotal = salesCash + salesCard + salesTransfer;

  // Cash paid out during the shift (expenses, salaries, advances…) leaves the
  // drawer, so the expected balance must subtract it; refunds of expenses add
  // it back.
  const cashExpenses = shiftCashExpenses(lastClosedAt);
  const expectedCash = salesCash - cashExpenses;

  return {
    shiftDate: today,
    closedAt: new Date().toISOString(),
    closedBy,
    salesCount: currentSales.length,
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

/** صافي المصروفات النقدية التي خرجت من الدرج بعد آخر إقفال. */
export function shiftCashExpenses(since: string): number {
  const rows = getStorageItem<WalletTransaction[]>(STORAGE_KEYS.WALLET_TRANSACTIONS, []);
  if (!Array.isArray(rows)) return 0;
  const cashOutSubTypes = new Set(['expense', 'salary_payment', 'employee_advance']);
  const cashBackSubTypes = new Set(['expense_reversal']);
  return rows.reduce((total, row) => {
    if (!row || typeof row !== 'object') return total;
    if (String(row.date ?? '') < since) return total;
    const amount = toNumber(row.amount);
    if (cashOutSubTypes.has(String(row.subType ?? '')) && row.type === 'withdrawal') return total + amount;
    if (cashBackSubTypes.has(String(row.subType ?? '')) && row.type === 'deposit') return total - amount;
    return total;
  }, 0);
}
