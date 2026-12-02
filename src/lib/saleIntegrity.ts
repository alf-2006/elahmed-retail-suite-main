import type { Sale } from '@/domain/types';

/** Write/numbering paths must not treat an unreadable source as an empty store. */
export function readBrowserSalesSource(key: string): Sale[] {
  const raw = localStorage.getItem(key);
  if (raw === null) return [];
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
    throw new Error('تعذر قراءة مصدر فواتير المبيعات — راجع سجل المبيعات قبل إعادة المحاولة.');
  }
  return rows as Sale[];
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

const headerNumbers = ['subtotal', 'discount', 'total', 'totalCost', 'grossProfit', 'marginPct'] as const;
const headerStrings = ['id', 'invoiceNumber', 'date', 'paymentMethod', 'employee'] as const;
const optionalStrings = ['customerId', 'customerName', 'voidedAt', 'voidReason', 'voidedBy'] as const;
const itemNumbers = ['qty', 'price', 'cost'] as const;
const batchNumbers = ['qtyFromBatch', 'costPrice', 'salePrice', 'profit'] as const;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const optionalText = (value: unknown) => value === undefined || value === null || value === '' ? null : value;

function canonicalBatch(value: unknown): string | null {
  const batch = record(value);
  if (!batch || typeof batch.batchId !== 'string' || !batchNumbers.every(key => finite(batch[key]))) return null;
  return JSON.stringify([batch.batchId, ...batchNumbers.map(key => batch[key])]);
}

function canonicalItem(value: unknown): string | null {
  const item = record(value);
  if (!item || typeof item.productId !== 'string' || typeof item.name !== 'string'
      || !itemNumbers.every(key => finite(item[key])) || !finite(item.lineDiscount ?? 0)) return null;
  const batches = item.batches ?? [];
  if (!Array.isArray(batches)) return null;
  const batchKeys = batches.map(canonicalBatch);
  if (batchKeys.some(key => key === null)) return null;
  return JSON.stringify([item.productId, item.name, ...itemNumbers.map(key => item[key]),
    item.lineDiscount ?? 0, optionalText(item.warehouseId), batchKeys.sort()]);
}

function canonicalReceipt(value: unknown): string | null {
  const sale = record(value);
  if (!sale || !headerStrings.every(key => typeof sale[key] === 'string')
      || !headerNumbers.every(key => finite(sale[key])) || !Array.isArray(sale.items)) return null;
  if (['cashAmount', 'cardAmount'].some(key => sale[key] != null && !finite(sale[key]))) return null;
  const items = sale.items.map(canonicalItem);
  if (items.some(item => item === null)) return null;
  // Compare a multiset, not an array or a Set: SQLite orders lines by generated
  // UUID, and repeated equal lines are still consequential. NULL/undefined/empty
  // optional values and absent/empty batches are equivalent on its read boundary.
  // Legacy returnedAt/returnRecordId are not SQLite columns; status IS compared.
  return JSON.stringify([...headerStrings.map(key => sale[key]), ...headerNumbers.map(key => sale[key]),
    sale.cashAmount ?? null, sale.cardAmount ?? null, ...optionalStrings.map(key => optionalText(sale[key])),
    sale.status ?? 'active', items.sort()]);
}

/** An ID alone is not a persistence acknowledgement of the submitted receipt. */
export function matchesDurableSale(expected: Sale, actual: unknown): boolean {
  const expectedKey = canonicalReceipt(expected);
  return expectedKey !== null && expectedKey === canonicalReceipt(actual);
}
