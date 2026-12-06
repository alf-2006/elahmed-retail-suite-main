// ============================================================
// invoiceNumbering.ts — يقرأ إعدادات ترقيم الفواتير من صفحة
// الإعدادات (gx_invoice_settings) ويولّد الرقم التالي ببادئة
// وعدد أرقام يحددهما المستخدم.
// ============================================================
import { STORAGE_KEYS } from '@/config';
import { getStorageItem } from '@/lib/localStorageHelper';
import { writeSaleStorage } from '@/lib/saleWriteJournal';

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

export const MAX_INVOICE_PREFIX_LENGTH = 10;

function sanitizePrefix(prefix: unknown, fallback: string): string {
  const value = typeof prefix === 'string' ? prefix.trim().slice(0, MAX_INVOICE_PREFIX_LENGTH) : '';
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

/** يطبّع قيم البادئة/العدد قبل الحفظ حتى لا تُحفظ قيم مثل padding = 0 (SAL-5). */
/**
 * خطأ إدخال مرئي لإعدادات ترقيم الفاتورة (أو null لو القيم صالحة).
 * الحفظ كان بيصلّح القيم الغلط بصمت (بادئة فاضية → البادئة الافتراضية،
 * padding صفر → 6) فالمستخدم كان فاكر إن اللي كتبه اتطبق.
 */
export function invoiceNumberingError(numbering: Partial<InvoiceNumbering>): string | null {
  const prefix = (numbering.prefix ?? '').trim();
  if (!prefix) return 'البادئة مطلوبة';
  if (/[\u0600-\u06FF]/.test(prefix)) return 'البادئة لازم تكون حروف/أرقام إنجليزية';
  const padding = Number(numbering.padding);
  if (!Number.isInteger(padding) || padding < 1 || padding > 10) {
    return 'عدد الأرقام لازم يكون من 1 إلى 10';
  }
  return null;
}

export function normalizeInvoiceNumbering(
  type: InvoiceNumberingType,
  numbering?: Partial<InvoiceNumbering>,
): InvoiceNumbering {
  const fallback = DEFAULT_INVOICE_NUMBERING[type];
  return {
    prefix: sanitizePrefix(numbering?.prefix, fallback.prefix),
    padding: sanitizePadding(numbering?.padding, fallback.padding),
  };
}

export function formatInvoiceNumber(
  type: InvoiceNumberingType,
  sequence: number,
  numbering?: InvoiceNumbering,
): string {
  const { prefix, padding } = numbering ?? getInvoiceNumbering(type);
  const safeSequence = Math.max(1, Math.floor(Number(sequence) || 1));
  return `${prefix}${String(safeSequence).padStart(padding, '0')}`;
}

/** أكبر رقم تسلسلي موجود بنفس البادئة الحالية. */
export function maxInvoiceSequence(
  type: InvoiceNumberingType,
  existingNumbers: Array<string | undefined | null>,
  numbering?: InvoiceNumbering,
): number {
  const { prefix } = numbering ?? getInvoiceNumbering(type);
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
/** أكبر تسلسل مبيعات في قاعدة بيانات Electron (المصدر الحقيقي في التطبيق). */
function electronSalesMaxSequence(): number {
  try {
    const ipc = (window as typeof window & { electron?: { ipcRenderer?: { sendSync?: (channel: string) => unknown } } }).electron?.ipcRenderer;
    if (!ipc?.sendSync) return 0;
    const value = Number(ipc.sendSync('db-sync:sales:maxInvoiceSequence'));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

export function nextInvoiceNumber(
  type: InvoiceNumberingType,
  existingNumbers: Array<string | undefined | null>,
): string {
  const used = new Set(existingNumbers.filter((value): value is string => Boolean(value)));
  // العدّاد المحفوظ يمنع إعادة استخدام رقم فاتورة اتحذفت (كان PI-0003 يرجع PI-0003
  // بعد حذف آخر فاتورة لأن الترقيم كان يعتمد على الأرقام الموجودة فقط).
  const dbSequence = type === 'sales' ? electronSalesMaxSequence() : 0;
  let sequence = Math.max(storedInvoiceSequence(type), maxInvoiceSequence(type, existingNumbers), dbSequence) + 1;
  let candidate = formatInvoiceNumber(type, sequence);
  let guard = 0;
  while (used.has(candidate) && guard < 10000) {
    sequence += 1;
    candidate = formatInvoiceNumber(type, sequence);
    guard += 1;
  }
  persistInvoiceSequence(type, sequence);
  return candidate;
}

function persistInvoiceSequence(type: InvoiceNumberingType, sequence: number): void {
  const key = INVOICE_COUNTER_KEYS[type];
  if (!key) return;
  try {
    const current = storedInvoiceSequence(type);
    if (sequence > current) writeSaleStorage(key, String(sequence));
  } catch (error) {
    // A sequence that was not persisted must not be presented as a durable
    // receipt identity. Callers inside a transaction must roll back instead
    // of accepting a sale that could reuse this number after reload.
    const name = error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name)
      : '';
    throw new Error(
      name === 'QuotaExceededError'
        ? 'تعذر حفظ عداد الفاتورة بسبب امتلاء مساحة التخزين.'
        : 'تعذر حفظ عداد الفاتورة — راجع مساحة التخزين وسجل المبيعات قبل إعادة المحاولة.',
    );
  }
}

/** مصادر الأرقام الموجودة لكل نوع — تُستخدم لمعاينة «رقم الفاتورة التالي» في الإعدادات. */
const INVOICE_NUMBER_SOURCES: Record<InvoiceNumberingType, string[]> = {
  sales: [STORAGE_KEYS.SALES],
  expense: [STORAGE_KEYS.EXPENSES],
  repair: [STORAGE_KEYS.REPAIR_TICKETS, STORAGE_KEYS.MAINTENANCE],
  return_: [STORAGE_KEYS.RETURNS],
  purchase: [STORAGE_KEYS.PURCHASE_INVOICES],
};

/** كل الأرقام المستخدمة فعلاً لهذا النوع (فواتير المبيعات، المصروفات، تذاكر الصيانة...). */
export function getExistingInvoiceNumbers(type: InvoiceNumberingType): string[] {
  const numbers: string[] = [];
  for (const key of INVOICE_NUMBER_SOURCES[type]) {
    let rows: unknown = [];
    try {
      rows = getStorageItem<unknown>(key, []);
    } catch {
      rows = [];
    }
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const record = row as Record<string, unknown>;
      // المرتجعات بتخزّن رقمها في returnNumber، ومن غيرها كانت المعاينة في
      // الإعدادات بتقول "آخر رقم مستخدم: 0" و"التالي RET-000001" رغم وجود مرتجعات.
      const value = record.invoiceNumber ?? record.ticket_no ?? record.orderNumber ?? record.returnNumber;
      if (typeof value === 'string' && value.trim()) numbers.push(value.trim());
    }
  }
  return numbers;
}

/** الرقم التالي كما سيُطبَع، مع إمكانية معاينته قبل الحفظ (بادئة/عدد أرقام جديدة). */
/**
 * عدّاد تسلسلي محفوظ لكل نوع (المبيعات بتحفظ عدّادًا مستقلًا في
 * gx_invoice_counter_sales حتى لو تغيّرت البادئة). المعاينة لازم تحسبه
 * وإلا تظهر «التالي: SL0001» بينما الفاتورة الفعلية بتبقى SL0014.
 */
const INVOICE_COUNTER_KEYS: Record<InvoiceNumberingType, string> = {
  sales: 'gx_invoice_counter_sales',
  expense: 'gx_invoice_counter_expense',
  repair: 'gx_invoice_counter_repair',
  return_: 'gx_invoice_counter_return',
  purchase: 'gx_invoice_counter_purchase',
};

export function storedInvoiceSequence(type: InvoiceNumberingType): number {
  const key = INVOICE_COUNTER_KEYS[type];
  try {
    const value = Number(localStorage.getItem(key) || 0);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

export function previewInvoiceNumber(
  type: InvoiceNumberingType,
  numbering?: InvoiceNumbering,
): string {
  const effective = numbering ?? getInvoiceNumbering(type);
  const numbers = getExistingInvoiceNumbers(type);
  const used = new Set(numbers);
  const dbSequence = type === 'sales' ? electronSalesMaxSequence() : 0;
  let sequence = Math.max(storedInvoiceSequence(type), maxInvoiceSequence(type, numbers, effective), dbSequence) + 1;
  let candidate = formatInvoiceNumber(type, sequence, effective);
  let guard = 0;
  while (used.has(candidate) && guard < 10000) {
    sequence += 1;
    candidate = formatInvoiceNumber(type, sequence, effective);
    guard += 1;
  }
  return candidate;
}

/** آخر رقم تسلسلي مستخدم فعلاً لهذا النوع. */
export function lastUsedInvoiceSequence(type: InvoiceNumberingType): number {
  return Math.max(storedInvoiceSequence(type), maxInvoiceSequence(type, getExistingInvoiceNumbers(type)));
}
