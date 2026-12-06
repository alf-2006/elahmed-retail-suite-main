// ============================================================
// GX GLEAMEX - Expenses Data Layer
// ============================================================

import { expenseDescriptionError, normalizeExpenseDescription } from '@/domain/expenseText';
import { Expense, ExpenseCategory } from '@/domain/types';
import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';
import { postExpenseMovement, reverseExpenseMovement } from '@/data/walletsData';
import { postExpenseAdjustment } from '@/data/walletsData';
import { moneyAmountError } from '@/domain/money';
import { toLocalDateKey } from '@/domain/dateKeys';
import { nextInvoiceNumber } from '@/lib/invoiceNumbering';

const KEY = STORAGE_KEYS.EXPENSES;

interface ExpenseRow {
  id: string;
  invoiceNumber?: string | null;
  category: ExpenseCategory;
  description?: string | null;
  amount: number;
  date: string;
  addedBy?: string | null;
  employee?: string | null;
  createdAt?: string | null;
}

function normalizeExpense(row: Partial<ExpenseRow>): Expense {
  return {
    id: String(row.id ?? crypto.randomUUID()),
    invoiceNumber: row.invoiceNumber ? String(row.invoiceNumber) : undefined,
    date: String(row.date ?? toLocalDateKey(new Date())),
    description: normalizeExpenseDescription(String(row.description ?? '')),
    amount: Number(row.amount ?? 0),
    category: (row.category ?? 'other') as ExpenseCategory,
    addedBy: row.addedBy ? String(row.addedBy) : (row.employee ? String(row.employee) : ''),
    createdAt: row.createdAt || new Date().toISOString(),
  };
}

function toExpenseRow(expense: Expense) {
  return {
    id: expense.id,
    invoiceNumber: expense.invoiceNumber || null,
    category: expense.category,
    description: expense.description,
    amount: expense.amount,
    date: expense.date,
    addedBy: expense.addedBy || null,
    employee: expense.addedBy || null,
    createdAt: expense.createdAt,
  };
}

function loadLocalExpenses(): Expense[] {
  const saved = getStorageItem<Expense[]>(KEY, []);
  return (Array.isArray(saved) ? saved : []).map(normalizeExpense);
}

function persistElectronExpenses(expenses: Expense[]): void {
  const existing = new Map(getExpenses().map((expense) => [expense.id, expense]));
  const nextIds = new Set(expenses.map((expense) => expense.id));

  for (const expense of expenses.map(normalizeExpense)) {
    const payload = toExpenseRow(expense);
    if (existing.has(expense.id)) {
      callElectronSync('db-sync:expenses:update', expense.id, payload);
    } else {
      callElectronSync('db-sync:expenses:add', payload);
    }
  }

  for (const id of existing.keys()) {
    if (!nextIds.has(id)) {
      callElectronSync('db-sync:expenses:delete', id);
    }
  }

  emitDataChange(KEY);
}

export function getExpenses(): Expense[] {
  if (hasElectronIpc()) {
    const rows = readElectronSync<ExpenseRow[]>('db-sync:expenses:get', []);
    return rows.map(normalizeExpense);
  }

  return loadLocalExpenses();
}

export function saveExpenses(expenses: Expense[]): void {
  const normalized = expenses.map(normalizeExpense);

  if (hasElectronIpc()) {
    persistElectronExpenses(normalized);
    return;
  }

  setStorageItem(KEY, normalized);
}

export function addExpense(expense: Omit<Expense, 'id' | 'createdAt'>): Expense {
  const descriptionError = expenseDescriptionError(expense.description);
  if (descriptionError) {
    throw new Error(descriptionError);
  }
  const amountError = moneyAmountError(expense.amount);
  if (amountError) {
    throw new Error(amountError);
  }
  const existingExpenses = getExpenses();
  // حجز العداد قبل ترحيل الخزنة والحفظ: فشل quota هنا يوقف العملية
  // بالكامل، لا أن يترك حركة مصروف بلا قيد مرئي.
  const invoiceNumber = nextInvoiceNumber('expense', existingExpenses.map((item) => item.invoiceNumber));
  const newExpense = normalizeExpense({
    ...expense,
    invoiceNumber,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
  void postExpenseMovement(newExpense).catch((error) => console.error('Failed to post expense to wallet', error));

  if (hasElectronIpc()) {
    const saved = callElectronSync<ExpenseRow>('db-sync:expenses:add', toExpenseRow(newExpense));
    emitDataChange(KEY);
    return normalizeExpense(saved ?? newExpense);
  }

  saveExpenses([...loadLocalExpenses(), newExpense]);
  return newExpense;
}

export function deleteExpense(id: string): void {
  const removed = getExpenses().find((expense) => expense.id === id);
  if (removed) {
    void reverseExpenseMovement(removed).catch((error) => console.error('Failed to reverse expense from wallet', error));
  }
  if (hasElectronIpc()) {
    callElectronSync('db-sync:expenses:delete', id);
    emitDataChange(KEY);
    return;
  }

  setStorageItem(KEY, loadLocalExpenses().filter((expense) => expense.id !== id));
}

/**
 * Edits an existing expense. The cash drawer is adjusted by the amount
 * difference (extra withdrawal when raised, deposit when lowered).
 */
export function updateExpense(id: string, changes: Partial<Omit<Expense, 'id' | 'createdAt'>>): Expense | undefined {
  const current = getExpenses().find((expense) => expense.id === id);
  if (!current) return undefined;

  const updated = normalizeExpense({ ...current, ...changes, id: current.id, createdAt: current.createdAt });
  if (updated.description.trim() === '') updated.description = current.description;
  if (moneyAmountError(updated.amount)) updated.amount = current.amount;

  void postExpenseAdjustment(current, updated).catch((error) => console.error('Failed to adjust expense in wallet', error));

  if (hasElectronIpc()) {
    callElectronSync('db-sync:expenses:update', id, toExpenseRow(updated));
    emitDataChange(KEY);
    return updated;
  }

  setStorageItem(KEY, loadLocalExpenses().map((expense) => (expense.id === id ? updated : expense)));
  return updated;
}

export function getExpenseCategoryLabel(cat: ExpenseCategory): string {
  const labels: Record<ExpenseCategory, string> = {
    rent: 'إيجار',
    utilities: 'مرافق (كهرباء/مياه)',
    salaries: 'رواتب',
    supplies: 'مستلزمات',
    maintenance: 'صيانة',
    transport: 'مواصلات',
    other: 'أخرى',
  };
  return labels[cat] ?? cat;
}

export function getMonthlyTotal(month: string): number {
  return getExpenses()
    .filter((expense) => expense.date.startsWith(month))
    .reduce((sum, expense) => sum + expense.amount, 0);
}
