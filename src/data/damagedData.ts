// ============================================================
// Damaged/Waste Items - Data Layer
// ============================================================

import { damagedTextError, normalizeDamagedText } from '@/domain/damagedText';
import { DamagedItem } from '@/domain/types';
import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from '@/domain/money';
import { toLocalDateKey } from '@/domain/dateKeys';
import { parseDamagedStockEffect } from '@/domain/damagedStock';
import { persistDamagedStockChange } from './damagedStockPersistence';

/** Returns an Arabic message when a damaged record is out of range, otherwise null. */
export function damagedItemError(item: Pick<DamagedItem, 'quantity' | 'costPrice'>): string | null {
  if (!Number.isFinite(item.quantity) || item.quantity < 1 || !Number.isInteger(item.quantity)) {
    return 'الكمية لازم تكون عدد صحيح 1 على الأقل';
  }
  if (item.quantity > MAX_ITEM_QUANTITY) {
    return `الحد الأقصى للكمية ${MAX_ITEM_QUANTITY.toLocaleString('en-US')}`;
  }
  if (!Number.isFinite(item.costPrice) || item.costPrice < 0) {
    return 'سعر التكلفة غير صحيح';
  }
  if (item.costPrice > MAX_MONEY_AMOUNT) {
    return `الحد الأقصى لسعر التكلفة ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م`;
  }
  if (item.quantity * item.costPrice > MAX_MONEY_AMOUNT) {
    return `إجمالي الخسارة يتجاوز ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م`;
  }
  return null;
}

function assertDamagedItem(item: Pick<DamagedItem, 'quantity' | 'costPrice'>): void {
  const message = damagedItemError(item);
  if (message) throw new Error(message);
}

const KEY = STORAGE_KEYS.DAMAGED_ITEMS;

interface DamagedRow {
  id: string;
  date: string;
  productName?: string | null;
  productId?: string | null;
  quantity?: number | null;
  costPrice?: number | null;
  totalLoss?: number | null;
  estimatedLoss?: number | null;
  reason?: string | null;
  category?: string | null;
  inventoryType?: string | null;
  addedBy?: string | null;
  reportedBy?: string | null;
  createdAt?: string | null;
  stockEffect?: unknown;
}

function normalizeDamagedItem(row: Partial<DamagedRow>): DamagedItem {
  const quantity = Math.max(1, Number(row.quantity ?? 1));
  // Prefer current field names; fall back to legacy DB column names.
  const rawLoss = Number(row.totalLoss ?? row.estimatedLoss ?? 0);
  const costPrice = Number(row.costPrice ?? (quantity > 0 ? rawLoss / quantity : 0));
  // سجلات قديمة كانت تخزن الخسارة صفر مع وجود تكلفة — نحسبها بدل عرض 0 ج.م.
  const totalLoss = rawLoss > 0 ? rawLoss : Math.max(0, costPrice * quantity);

  return normalizeDamagedText({
    id: String(row.id ?? crypto.randomUUID()),
    date: String(row.date ?? toLocalDateKey(new Date())),
    productName: String(row.productName ?? ''),
    productId: row.productId ? String(row.productId) : undefined,
    quantity,
    costPrice,
    totalLoss,
    reason: String(row.reason ?? ''),
    category: (row.category ?? row.inventoryType ?? 'other') as DamagedItem['category'],
    addedBy: row.addedBy ? String(row.addedBy) : (row.reportedBy ? String(row.reportedBy) : ''),
    createdAt: String(row.createdAt ?? new Date().toISOString()),
    stockEffect: parseDamagedStockEffect(row.stockEffect),
  });
}

function toDamagedRow(item: DamagedItem): DamagedRow {
  return {
    id: item.id,
    date: item.date,
    productName: item.productName,
    productId: item.productId ?? null,
    quantity: item.quantity,
    costPrice: item.costPrice,
    estimatedLoss: item.totalLoss,
    reason: item.reason,
    inventoryType: item.category,
    reportedBy: item.addedBy || null,
    createdAt: item.createdAt,
    stockEffect: item.stockEffect ?? null,
  };
}

function loadLocalDamagedItems(): DamagedItem[] {
  const saved = getStorageItem<DamagedItem[]>(KEY, []);
  return (Array.isArray(saved) ? saved : []).map(normalizeDamagedItem);
}

function persistElectronDamagedItems(items: DamagedItem[]): void {
  const existing = new Map(getDamagedItems().map((item) => [item.id, item]));
  const nextIds = new Set(items.map((item) => item.id));

  for (const item of items.map(normalizeDamagedItem)) {
    const payload = toDamagedRow(item);
    if (existing.has(item.id)) {
      callElectronSync('db-sync:damaged_items:update', item.id, payload);
    } else {
      callElectronSync('db-sync:damaged_items:add', payload);
    }
  }

  for (const id of existing.keys()) {
    if (!nextIds.has(id)) {
      callElectronSync('db-sync:damaged_items:delete', id);
    }
  }

  emitDataChange(KEY);
}

export function getDamagedItems(): DamagedItem[] {
  if (hasElectronIpc()) {
    const rows = readElectronSync<DamagedRow[]>('db-sync:damaged_items:get', []);
    return rows.map(normalizeDamagedItem);
  }

  return loadLocalDamagedItems();
}

export function saveDamagedItems(items: DamagedItem[]): void {
  const normalized = items.map(normalizeDamagedItem);

  if (hasElectronIpc()) {
    persistElectronDamagedItems(normalized);
    return;
  }

  setStorageItem(KEY, normalized);
}

/** Business writes own both the document and its stock effects. Snapshot import uses saveDamagedItems. */
export function addDamagedItem(item: Omit<DamagedItem, 'id' | 'createdAt'>, userId = 'system'): DamagedItem {
  assertDamagedItem(item);
  const textError = damagedTextError(item);
  if (textError) throw new Error(textError);
  const newItem = normalizeDamagedItem({
    ...item,
    stockEffect: undefined, // Only the planner can establish new stock provenance.
    totalLoss: item.quantity * item.costPrice,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
  return persistDamagedStockChange(null, newItem, userId)!;
}

export function updateDamagedItem(id: string, updates: Partial<DamagedItem>, userId = 'system'): void {
  const current = getDamagedItems().find(item => item.id === id);
  if (!current) throw new Error('تعذر العثور على سجل الهالك المطلوب');
  const next = { ...current, ...updates, id: current.id, createdAt: current.createdAt, stockEffect: current.stockEffect };
  assertDamagedItem(next);
  const textError = damagedTextError(next);
  if (textError) throw new Error(textError);
  // Metadata edits must not rewrite legacy financial facts (some old rows have
  // an explicit loss but no usable unit-cost field). Recalculate only on a change.
  next.totalLoss = next.quantity === current.quantity && next.costPrice === current.costPrice
    ? current.totalLoss : next.quantity * next.costPrice;
  persistDamagedStockChange(current, normalizeDamagedItem(next), userId);
}

export function deleteDamagedItem(id: string, userId = 'system'): void {
  const current = getDamagedItems().find(item => item.id === id);
  if (!current) throw new Error('تعذر العثور على سجل الهالك المطلوب');
  persistDamagedStockChange(current, null, userId);
}

export function getTotalLossesThisMonth(): number {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  return getDamagedItems()
    .filter((item) => {
      const d = new Date(item.date);
      return !Number.isNaN(d.getTime()) && d >= startOfMonth && d < new Date(now.getFullYear(), now.getMonth() + 1, 1);
    })
    .reduce((sum, item) => sum + item.totalLoss, 0);
}
