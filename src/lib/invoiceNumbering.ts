// ============================================================
// invoiceNumbering.ts — يقرأ إعدادات ترقيم الفواتير من صفحة
// الإعدادات (gx_invoice_settings) ويولّد الرقم التالي ببادئة
// وعدد أرقام يحددهما المستخدم.
// ============================================================
import { STORAGE_KEYS } from '@/config';
import { getStorageItem } from '@/lib/localStorageHelper';

export type InvoiceNumberingType = 'sales' | 'expense' | 'repair' | 'return_' | 'purchase';

export interface InvoiceNumbering {
  prefix: string;
  padding: number;
}

/** القيم الافتراضية — تُطابق القيم المعروضة في تبويب إعدادات الفواتير. */
export const DEFAULT_INVOICE_NUMBERING: Record<InvoiceNumberingType, InvoiceNumbering> = {
  sales: { prefix: 'ACC-', padding: 6 },
  expense: { prefix: 'EXP-', padding: 6 },
  repair: { prefix: 'REP-', padding: 6 },
  return_: { prefix: 'RET-', padding: 4 },
  purchase: { prefix: 'PI-', padding: 4 },
};

function sanitizePrefix(prefix: unknown, fallback: string): string {
  const value = typeof prefix === 'string' ? prefix.trim() : '';
  return value || fallback;
}

function sanitizePadding(padding: unknown, fallback: number): number {
  const value = Number(padding);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(12, Math.round(value));
}

export function getInvoiceNumbering(type: InvoiceNumberingType): InvoiceNumbering {
  const fallback = DEFAULT_INVOICE_NUMBERING[type];
  try {
    const raw = getStorageItem<Record<string, { prefix?: string; padding?: number }>>(STORAGE_KEYS.INVOICE_SETTINGS, {});
    const entry = raw?.[type];
    return {
      prefix: sanitizePrefix(entry?.prefix, fallback.prefix),
      padding: sanitizePadding(entry?.padding, fallback.padding),
    };
  } catch {
    return { ...fallback };
  }
}

export function formatInvoiceNumber(type: InvoiceNumberingType, sequence: number): string {
  const { prefix, padding } = getInvoiceNumbering(type);
  const safeSequence = Math.max(1, Math.floor(Number(sequence) || 1));
  return `${prefix}${String(safeSequence).padStart(padding, '0')}`;
}

/** أكبر رقم تسلسلي موجود بنفس البادئة الحالية. */
export function maxInvoiceSequence(type: InvoiceNumberingType, existingNumbers: Array<string | undefined | null>): number {
  const { prefix } = getInvoiceNumbering(type);
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}(\\d+)$`);
  return existingNumbers.reduce((max, value) => {
    if (!value) return max;
    const match = pattern.exec(String(value));
    if (!match) return max;
    const sequence = Number.parseInt(match[1], 10);
    return Number.isFinite(sequence) ? Math.max(max, sequence) : max;
  }, 0);
}

/**
 * يولّد الرقم التالي مع التأكد أنه غير مستخدم فعلاً.
 * يحافظ على أرقام قديمة بصيغة أخرى (مثل INV-...) ولا يعيد استخدام أرقامها.
 */
export function nextInvoiceNumber(
  type: InvoiceNumberingType,
  existingNumbers: Array<string | undefined | null>,
): string {
  const used = new Set(existingNumbers.filter((value): value is string => Boolean(value)));
  let sequence = maxInvoiceSequence(type, existingNumbers) + 1;
  let candidate = formatInvoiceNumber(type, sequence);
  let guard = 0;
  while (used.has(candidate) && guard < 10000) {
    sequence += 1;
    candidate = formatInvoiceNumber(type, sequence);
    guard += 1;
  }
  return candidate;
}
