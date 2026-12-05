// ============================================================
// ELAHMED RETAIL OS - Sale Repository
// Data access for sales with SQLite bridge in Electron
// ============================================================

import { normalizeVoidReason } from '@/domain/voidReason';
import { Sale, SaleItem } from '@/domain/types';
import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';
import { nextInvoiceNumber } from '@/lib/invoiceNumbering';
import { withStorageLock } from '@/lib/storageLock';
import { matchesDurableSale, readBrowserSalesSource } from '@/lib/saleIntegrity';

const STORAGE_KEY = STORAGE_KEYS.SALES;
const LEGACY_STORAGE_KEY = STORAGE_KEYS.SALES_LEGACY;
const SALES_LOCK_KEY = 'gx_sales_write_lock_v1';
const SALES_WRITE_ATTEMPTS = 3;

interface SaleItemRow {
  productId?: string;
  name?: string;
  qty?: number | null;
  price?: number | null;
  cost?: number | null;
  lineDiscount?: number | null;
  batches?: unknown;
  warehouseId?: string | null;
}

interface SaleRow {
  id?: string;
  invoiceNumber?: string;
  date?: string;
  items?: SaleItemRow[];
  subtotal?: number | null;
  discount?: number | null;
  total?: number | null;
  totalCost?: number | null;
  grossProfit?: number | null;
  marginPct?: number | null;
  paymentMethod?: string | null;
  cashAmount?: number | null;
  cardAmount?: number | null;
  employee?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  voidedAt?: string | null;
  voidReason?: string | null;
  voidedBy?: string | null;
  status?: string | null;
  returnedAt?: string;
  returnRecordId?: string;
}

let salesCache: Sale[] | null = null;

/** Clear the in-memory view after a failed multi-key sale transaction. */
export function invalidateSaleCache(): void {
  salesCache = null;
}

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeSaleItem(item: SaleItemRow): SaleItem {
  return {
    productId: String(item.productId ?? ''),
    name: String(item.name ?? ''),
    qty: Math.max(0, Math.round(toNumber(item.qty))),
    price: toNumber(item.price),
    cost: toNumber(item.cost),
    lineDiscount: toNumber(item.lineDiscount),
    batches: Array.isArray(item.batches) ? item.batches : undefined,
    warehouseId: item.warehouseId ? String(item.warehouseId) : undefined,
  };
}

function normalizeSale(row: SaleRow): Sale {
  return {
    id: String(row.id ?? crypto.randomUUID()),
    invoiceNumber: String(row.invoiceNumber ?? ''),
    date: String(row.date ?? new Date().toISOString()),
    items: Array.isArray(row.items) ? row.items.map(normalizeSaleItem) : [],
    subtotal: toNumber(row.subtotal),
    discount: toNumber(row.discount),
    total: toNumber(row.total),
    totalCost: toNumber(row.totalCost),
    grossProfit: toNumber(row.grossProfit),
    marginPct: toNumber(row.marginPct),
    paymentMethod: (row.paymentMethod ?? 'cash') as Sale['paymentMethod'],
    cashAmount: row.cashAmount === undefined || row.cashAmount === null ? undefined : toNumber(row.cashAmount),
    cardAmount: row.cardAmount === undefined || row.cardAmount === null ? undefined : toNumber(row.cardAmount),
    employee: String(row.employee ?? 'system'),
    customerId: row.customerId ? String(row.customerId) : undefined,
    customerName: row.customerName ? String(row.customerName) : undefined,
    status: (row.status as Sale['status']) ?? 'active',
    returnedAt: row.returnedAt,
    returnRecordId: row.returnRecordId,
    voidedAt: row.voidedAt ? String(row.voidedAt) : null,
    voidReason: row.voidReason ? normalizeVoidReason(String(row.voidReason)) ?? null : null,
    voidedBy: row.voidedBy ? String(row.voidedBy) : null,
  };
}

function sortSales(items: Sale[]): Sale[] {
  return [...items].sort((left, right) => right.date.localeCompare(left.date) || right.invoiceNumber.localeCompare(left.invoiceNumber));
}

function setSalesState(sales: Sale[]): void {
  salesCache = sortSales(sales.map(normalizeSale));
}

function loadSalesFromKey(key: string): Sale[] {
  try {
    const saved = getStorageItem<Sale[]>(key, []);
    if (!Array.isArray(saved)) return [];
    return sortSales(saved.map(normalizeSale));
  } catch {
    return [];
  }
}

function loadSales(): Sale[] {
  const currentSales = loadSalesFromKey(STORAGE_KEY);
  if (currentSales.length > 0) {
    return currentSales;
  }

  const legacySales = loadSalesFromKey(LEGACY_STORAGE_KEY);
  if (legacySales.length > 0) {
    persistSales(legacySales);
  }

  return legacySales;
}

function persistSales(sales: Sale[]): void {
  setStorageItem(STORAGE_KEY, sales);
}

function refreshElectronSales(activeOnly = false): Sale[] {
  const rows = readElectronSync<SaleRow[]>('db-sync:sales:get', [], activeOnly);
  const rowsArray = Array.isArray(rows) ? rows : [];
  const normalized = sortSales(rowsArray.map(normalizeSale));
  if (!activeOnly) {
    salesCache = normalized;
  }
  return normalized;
}

export function getAllSales(): Sale[] {
  if (hasElectronIpc()) {
    if (salesCache) return salesCache;
    return refreshElectronSales(false);
  }

  const sales = loadSales();
  setSalesState(sales);
  return sales;
}

export function getSaleById(id: string): Sale | undefined {
  return getAllSales().find((sale) => sale.id === id);
}

export function saveSale(sale: Sale): void {
  const normalized = normalizeSale(sale);

  if (hasElectronIpc()) {
    const confirmed = callElectronSync<SaleRow>('db-sync:sales:upsert', normalized);
    if (!confirmed || !matchesDurableSale(normalized, confirmed)) {
      // Inspection must not show a pre-write cached list if the commit happened
      // but its acknowledgement was lost or incomplete.
      salesCache = null;
      // Null IPC can mean failure OR loss of acknowledgement after a commit.
      // Never retry with a new receipt or claim that it was not persisted.
      throw new Error('تعذر تأكيد حفظ الفاتورة — راجع سجل المبيعات قبل إعادة المحاولة.');
    }
    // Upsert returns this receipt after commit. Avoid a full sales + items scan
    // per checkout; an absent cache will be loaded lazily on the next read.
    if (salesCache) setSalesState([...salesCache.filter(item => item.id !== normalized.id), normalizeSale(confirmed)]);
    emitDataChange(STORAGE_KEY);
    return;
  }

  // قراءة/دمج/كتابة داخل قفل، مع إعادة المحاولة لو تبويب تاني كتب في النص.
  // قبل كده كان كل تبويب بيكتب نسخته من الذاكرة، ففاتورة التبويب التاني
  // بتضيع بصمت (lost update).
  let verified = false;
  for (let attempt = 0; attempt < SALES_WRITE_ATTEMPTS; attempt += 1) {
    withStorageLock(SALES_LOCK_KEY, () => {
      const current = readBrowserSalesSource(STORAGE_KEY);
      const sales = sortSales((current.length > 0 ? current : readBrowserSalesSource(LEGACY_STORAGE_KEY)).map(normalizeSale));
      const index = sales.findIndex((item) => item.id === normalized.id);
      // رقم فاتورة مكرر (التبويبين ولّدوا نفس الرقم قبل أي حفظ) → نعيد الترقيم
      const clash = sales.some(
        (item) => item.id !== normalized.id && item.invoiceNumber === normalized.invoiceNumber,
      );
      // Preserve the identity of historical/imported duplicates on status updates.
      // Renumber only a new receipt or an explicit change to its display number.
      const assigningNumber = index < 0 || sales[index].invoiceNumber !== normalized.invoiceNumber;
      if (clash && assigningNumber) {
        normalized.invoiceNumber = nextInvoiceNumber('sales', sales.map((item) => item.invoiceNumber));
        sale.invoiceNumber = normalized.invoiceNumber;
      }
      if (index >= 0) {
        sales[index] = normalized;
      } else {
        sales.push(normalized);
      }
      persistSales(sales);
    });
    const verify = readBrowserSalesSource(STORAGE_KEY);
    const receipt = verify.find(item => item.id === normalized.id);
    if (matchesDurableSale(normalized, receipt)
        && receipt?.returnedAt === normalized.returnedAt
        && receipt?.returnRecordId === normalized.returnRecordId) {
      setSalesState(verify.map(normalizeSale));
      verified = true;
      break;
    }
    // Keep bounded absent/lost-write retries, but do not overwrite a present
    // conflicting receipt merely to force acknowledgement to pass.
    if (receipt) break;
  }
  // Returning normally is the checkout's persistence acknowledgement. Exhausted
  // retries must not acknowledge a sale that could not be read back. This does
  // not recover data or protect against a later explicit overwrite of storage.
  if (!verified) {
    throw new Error('تعذر تأكيد حفظ الفاتورة — راجع سجل المبيعات قبل إعادة المحاولة.');
  }
  emitDataChange(STORAGE_KEY);
}

export function getSalesByDateRange(start: string, end: string): Sale[] {
  return getAllSales().filter((sale) => sale.date >= start && sale.date <= end);
}

export function getActiveSales(): Sale[] {
  if (hasElectronIpc()) {
    return refreshElectronSales(true);
  }

  return getAllSales().filter((sale) => !sale.voidedAt && sale.status !== 'deleted');
}
