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
    totalLoss: item.totalLoss,
    estimatedLoss: item.totalLoss,
    reason: item.reason,
    category: item.category,
    inventoryType: item.category,
    addedBy: item.addedBy || null,
    reportedBy: item.addedBy || null,
    createdAt: item.createdAt,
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

export function addDamagedItem(item: Omit<DamagedItem, 'id' | 'createdAt'>): DamagedItem {
  assertDamagedItem(item);
  const textError = damagedTextError(item);
  if (textError) throw new Error(textError);
  const newItem = normalizeDamagedItem({
    ...item,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });

  if (hasElectronIpc()) {
    const saved = callElectronSync<DamagedRow>('db-sync:damaged_items:add', toDamagedRow(newItem));
    emitDataChange(KEY);
    return normalizeDamagedItem(saved ?? newItem);
  }

  saveDamagedItems([...loadLocalDamagedItems(), newItem]);
  return newItem;
}

export function updateDamagedItem(id: string, updates: Partial<DamagedItem>): void {
  const current = loadLocalDamagedItems().find((item) => item.id === id);
  if (current) {
    assertDamagedItem({ quantity: updates.quantity ?? current.quantity, costPrice: updates.costPrice ?? current.costPrice });
    const textError = damagedTextError({
      productName: updates.productName ?? current.productName,
      reason: updates.reason ?? current.reason,
    });
    if (textError) throw new Error(textError);
  }
  if (hasElectronIpc()) {
    callElectronSync('db-sync:damaged_items:update', id, {
      date: updates.date,
      productName: updates.productName,
      productId: updates.productId ?? null,
      quantity: updates.quantity,
      costPrice: updates.costPrice,
      totalLoss: updates.totalLoss,
      estimatedLoss: updates.totalLoss,
      reason: updates.reason,
      category: updates.category,
      inventoryType: updates.category,
      addedBy: updates.addedBy ?? null,
      reportedBy: updates.addedBy ?? null,
    });
    emitDataChange(KEY);
    return;
  }

  const next = loadLocalDamagedItems().map((item) =>
    item.id === id ? normalizeDamagedItem({ ...item, ...updates }) : item,
  );
  setStorageItem(KEY, next);
}

export function deleteDamagedItem(id: string): void {
  if (hasElectronIpc()) {
    callElectronSync('db-sync:damaged_items:delete', id);
    emitDataChange(KEY);
    return;
  }

  setStorageItem(KEY, loadLocalDamagedItems().filter((item) => item.id !== id));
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
