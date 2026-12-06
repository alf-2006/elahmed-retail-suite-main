import { nextInvoiceNumber } from '@/lib/invoiceNumbering';
import { STORAGE_KEYS } from '@/config';
import { RETURN_REASON_MAX, normalizeReturnReason } from '@/domain/returnReason';
import { ReturnRecord } from '@/domain/types';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';
import { toLocalDateKey } from '@/domain/dateKeys';

export interface StoredReturnRecord extends ReturnRecord {
  reason?: string;
  processedBy?: string;
}

const STORAGE_KEY = STORAGE_KEYS.RETURNS;

let returnsCache: StoredReturnRecord[] | null = null;

function normalizeRecord(record: Partial<StoredReturnRecord>): StoredReturnRecord {
  return {
    id: String(record.id ?? crypto.randomUUID()),
    returnNumber: String(record.returnNumber ?? ''),
    originalInvoiceNumber: String(record.originalInvoiceNumber ?? ''),
    originalSaleId: String(record.originalSaleId ?? ''),
    date: String(record.date ?? toLocalDateKey(new Date())),
    items: Array.isArray(record.items)
      ? record.items.map((item) => ({
        productId: String(item.productId ?? ''),
        name: String(item.name ?? ''),
        qty: Number(item.qty ?? 0),
        price: Number(item.price ?? 0),
        cost: item.cost !== undefined ? Number(item.cost) : undefined,
        reason: String(item.reason ?? '').slice(0, RETURN_REASON_MAX),
      }))
      : [],
    totalRefund: Number(record.totalRefund ?? 0),
    reason: normalizeReturnReason(record.reason ? String(record.reason) : undefined),
    processedBy: record.processedBy ? String(record.processedBy) : undefined,
    createdAt: String(record.createdAt ?? new Date().toISOString()),
  };
}

function sortRecords(records: StoredReturnRecord[]): StoredReturnRecord[] {
  return [...records].sort((left, right) => (right.createdAt ?? '').localeCompare(left.createdAt ?? '') || right.id.localeCompare(left.id));
}

function setReturnsState(records: StoredReturnRecord[]): void {
  returnsCache = sortRecords(records.map(normalizeRecord));
}

function loadReturns(): StoredReturnRecord[] {
  const saved = getStorageItem<StoredReturnRecord[]>(STORAGE_KEY, []);
  return sortRecords((Array.isArray(saved) ? saved : []).map(normalizeRecord));
}

function refreshElectronReturns(): StoredReturnRecord[] {
  const rows = readElectronSync<StoredReturnRecord[]>('db-sync:returns:get', []);
  const rowsArray = Array.isArray(rows) ? rows : [];
  setReturnsState(rowsArray.map(normalizeRecord));
  return returnsCache ?? [];
}

function persistReturns(records: StoredReturnRecord[]): void {
  setStorageItem(STORAGE_KEY, records);
  setReturnsState(records);
  emitDataChange(STORAGE_KEY);
}

function getNextReturnNumber(records: StoredReturnRecord[]): string {
  return nextInvoiceNumber('return_', records.map((record) => record.returnNumber));
}

/**
 * كاش المرتجعات في Electron ما كانش بيتصفّر لو بيانات المرتجعات اتغيرت من
 * نافذة تانية أو مسار تاني، فالصفحات بتفضل تعرض قايمة قديمة لحد إعادة التشغيل.
 */
export function invalidateReturnsCache(): void {
  returnsCache = null;
}

if (typeof window !== 'undefined') {
  const handleExternalReturnChange = (event: Event) => {
    const key = (event as CustomEvent).detail?.key ?? (event as StorageEvent).key;
    if (key === STORAGE_KEY) returnsCache = null;
  };
  window.addEventListener('local-storage', handleExternalReturnChange);
  window.addEventListener('storage', handleExternalReturnChange);
}

export function getReturnRecords(): StoredReturnRecord[] {
  if (hasElectronIpc()) {
    if (returnsCache) return returnsCache;
    return refreshElectronReturns();
  }

  const records = loadReturns();
  setReturnsState(records);
  return returnsCache ?? [];
}

export function getReturnsBySaleId(originalSaleId: string): StoredReturnRecord[] {
  return getReturnRecords().filter((record) => record.originalSaleId === originalSaleId);
}

/** يحجز رقم المرتجع قبل الخزنة/المخزون؛ فشل الحصة يوقف السيناريو بلا آثار جزئية. */
export function reserveNextReturnNumber(): string {
  return getNextReturnNumber(getReturnRecords());
}

export function getReturnedQuantitiesBySaleId(originalSaleId: string): Record<string, number> {
  return getReturnsBySaleId(originalSaleId).reduce<Record<string, number>>((acc, record) => {
    record.items.forEach((item) => {
      acc[item.productId] = (acc[item.productId] ?? 0) + (Number(item.qty) || 0);
    });
    return acc;
  }, {});
}

export function addReturnRecord(
  data: Omit<StoredReturnRecord, 'id' | 'returnNumber' | 'createdAt'> & { returnNumber?: string },
): StoredReturnRecord {
  if (hasElectronIpc()) {
    const saved = callElectronSync<StoredReturnRecord>('db-sync:returns:add', data);
    const record = normalizeRecord(saved ?? {
      ...data,
      id: crypto.randomUUID(),
      returnNumber: data.returnNumber ?? '',
      createdAt: new Date().toISOString(),
    });
    const records = refreshElectronReturns();
    emitDataChange(STORAGE_KEY);
    return records.find((item) => item.id === record.id) ?? record;
  }

  const records = loadReturns();
  const record: StoredReturnRecord = normalizeRecord({
    ...data,
    id: crypto.randomUUID(),
    returnNumber: data.returnNumber || getNextReturnNumber(records),
    createdAt: new Date().toISOString(),
  });

  persistReturns([...records, record]);
  return record;
}
