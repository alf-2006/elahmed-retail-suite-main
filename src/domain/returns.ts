// ============================================================
// ELAHMED RETAIL OS — Returns Domain Logic
// Full/partial returns with stock restoration and audit
//
// FIX: Added existingReturns parameter + calculateAlreadyReturnedQty
//      to prevent double-return fraud: a cashier can no longer call
//      processReturn multiple times on the same invoice to receive
//      multiple cash refunds and multiple inventory credits.
// ============================================================

import { Sale, StockMovement, ReturnRecord, ReturnItem } from './types';
import { createStockMovement } from './stock';
import { createAuditEntry } from './audit';
import { toLocalDateKey } from './dateKeys';

export class ReturnError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReturnError';
  }
}

// Re-export types so callers can import from one place
export type { ReturnRecord, ReturnItem };

/**
 * Minimal shape needed to check already-returned quantities.
 * Compatible with both ReturnRecord (originalSaleId) from types.ts
 * and StoredReturnRecord from returnsData.ts (same field name).
 */
interface ReturnRecordLike {
  originalSaleId?: string;
  items: Array<{ productId: string; qty: number }>;
  totalRefund?: number;
}

/**
 * Calculate how many units of each product have already been returned
 * for a given sale, across all prior return records.
 */
export function calculateAlreadyReturnedQty(
  saleId: string,
  existingReturns: ReturnRecordLike[]
): Map<string, number> {
  const returned = new Map<string, number>();
  for (const ret of existingReturns) {
    if (ret.originalSaleId !== saleId) continue;
    for (const item of ret.items) {
      returned.set(item.productId, (returned.get(item.productId) ?? 0) + item.qty);
    }
  }
  return returned;
}

/**
 * هل يصبح المرتجع بعد تسجيل هذه الكميات إرجاعًا كاملًا للفاتورة؟
 * الإرجاع الكامل (عبر النموذج الجزئي باختيار كل الكميات) يجب أن يحذف الفاتورة
 * مثل زر "إرجاع الفاتورة بالكامل"، وإلا تبقى الفاتورة "نشطة" في القوائم
 * والتقارير رغم استرداد كل مبلغها.
 */
export function isFullReturn(
  sale: Pick<Sale, 'id' | 'items'>,
  alreadyReturned: Map<string, number>,
  currentReturn: { productId: string; qty: number }[]
): boolean {
  if (!sale.items.length) return false;
  const current = new Map<string, number>();
  for (const item of currentReturn) {
    current.set(item.productId, (current.get(item.productId) ?? 0) + item.qty);
  }
  // نفس المنتج ممكن يكون في أكتر من سطر (مثلاً اتنين بضمان وواحد من غير)،
  // والمقارنة بسطر واحد كانت بتعتبر إرجاع قطعة واحدة إرجاع كامل للفاتورة.
  const soldByProduct = new Map<string, number>();
  for (const line of sale.items) {
    soldByProduct.set(line.productId, (soldByProduct.get(line.productId) ?? 0) + line.qty);
  }
  return Array.from(soldByProduct.entries()).every(([productId, sold]) => {
    const returned = (alreadyReturned.get(productId) ?? 0) + (current.get(productId) ?? 0);
    return returned >= sold;
  });
}

/**
 * متوسط سعر الوحدة الصافي بعد خصم السطر وخصم الفاتورة.
 * كان الإرجاع يحسب الاسترداد بسعر القائمة فقط، فلو على الفاتورة خصم
 * (خصم إجمالي أو خصم سطر) كان العميل يسترد أكثر مما دفعه فعلاً.
 * نوزّع خصم الفاتورة على السطور بنسبة صافي كل سطر.
 */
/**
 * سعر الوحدة الصافي على مستوى المنتج (مش السطر): لو نفس المنتج موجود في
 * أكتر من سطر بأسعار مختلفة، استخدام أول سطر كان بيحسب استرداد غلط.
 */
export function calculateNetUnitPriceForProduct(
  sale: Pick<Sale, 'items' | 'discount'>,
  productId: string
): number {
  const lines = sale.items.filter((item) => item.productId === productId);
  if (lines.length === 0) return 0;
  const totalQty = lines.reduce((sum, item) => sum + Math.max(0, item.qty), 0);
  if (totalQty <= 0) return 0;
  const lineNetCents = (item: Sale['items'][number]) => {
    const gross = Math.round(item.price * 100) * Math.max(0, item.qty);
    const disc = Math.min(gross, Math.round((item.lineDiscount ?? 0) * 100));
    return gross - disc;
  };
  const productNetCents = lines.reduce((sum, item) => sum + lineNetCents(item), 0);
  const netSubtotalCents = sale.items.reduce((sum, item) => sum + lineNetCents(item), 0);
  const invoiceDiscountCents = Math.max(0, Math.round((sale.discount ?? 0) * 100));
  const allocatedDiscountCents =
    netSubtotalCents > 0
      ? Math.round((invoiceDiscountCents * productNetCents) / netSubtotalCents)
      : 0;
  const netCents = Math.max(0, productNetCents - allocatedDiscountCents);
  return netCents / 100 / totalQty;
}

export function calculateNetUnitPrice(
  sale: Pick<Sale, 'items' | 'discount'>,
  saleItem: Pick<Sale['items'][number], 'price' | 'qty' | 'lineDiscount'>
): number {
  const qty = saleItem.qty > 0 ? saleItem.qty : 1;
  const lineGrossCents = Math.round(saleItem.price * 100) * qty;
  const lineDiscountCents = Math.min(
    lineGrossCents,
    Math.round((saleItem.lineDiscount ?? 0) * 100)
  );
  const lineNetCents = lineGrossCents - lineDiscountCents;

  const netSubtotalCents = sale.items.reduce((sum, item) => {
    const gross = Math.round(item.price * 100) * item.qty;
    const disc = Math.min(gross, Math.round((item.lineDiscount ?? 0) * 100));
    return sum + gross - disc;
  }, 0);

  const invoiceDiscountCents = Math.max(0, Math.round((sale.discount ?? 0) * 100));
  const allocatedDiscountCents =
    netSubtotalCents > 0
      ? Math.round((invoiceDiscountCents * lineNetCents) / netSubtotalCents)
      : 0;

  const netLineCents = Math.max(0, lineNetCents - allocatedDiscountCents);
  return netLineCents / 100 / qty;
}

export function processReturn(
  sale: Sale,
  returnItems: { productId: string; qty: number }[],
  reason: string,
  userId: string,
  currentProductQuantities: Record<string, number>,
  /**
   * Pass ALL existing return records for this sale to prevent double-return fraud.
   * Accepts StoredReturnRecord[] from returnsData.ts (uses originalSaleId field).
   * If omitted, fraud guard is skipped — update all callers!
   */
  existingReturns: ReturnRecordLike[] = []
): {
  returnRecord: ReturnRecord;
  stockMovements: StockMovement[];
  auditEntries: ReturnType<typeof createAuditEntry>[];
} {
  if (!reason.trim()) {
    throw new ReturnError('سبب الإرجاع مطلوب');
  }

  if (sale.voidedAt !== null && sale.voidedAt !== undefined) {
    throw new ReturnError('لا يمكن إرجاع فاتورة ملغاة');
  }

  if (returnItems.length === 0) {
    throw new ReturnError('يجب تحديد منتج واحد على الأقل للإرجاع');
  }

  // ── Fraud guard: calculate already-returned quantities ──────────
  const alreadyReturned = calculateAlreadyReturnedQty(sale.id, existingReturns);

  const items: ReturnItem[] = [];
  const stockMovements: StockMovement[] = [];

  for (const ri of returnItems) {
    if (ri.qty <= 0) {
      throw new ReturnError('الكمية يجب أن تكون أكبر من صفر');
    }

    const saleItem = sale.items.find(si => si.productId === ri.productId);
    if (!saleItem) {
      throw new ReturnError(`المنتج ${ri.productId} غير موجود في الفاتورة`);
    }

    if (!Number.isInteger(ri.qty)) {
      throw new ReturnError(`كمية "${saleItem.name}" يجب أن تكون عددًا صحيحًا — لا يمكن إرجاع ${ri.qty} قطعة`);
    }
    const previouslyReturned = alreadyReturned.get(ri.productId) ?? 0;
    // إجمالي المباع من المنتج في كل السطور، مش كمية أول سطر فقط
    const soldTotal = sale.items
      .filter((line) => line.productId === ri.productId)
      .reduce((sum, line) => sum + line.qty, 0);
    const maxReturnable = soldTotal - previouslyReturned;

    if (maxReturnable <= 0) {
      throw new ReturnError(
        `تم إرجاع "${saleItem.name}" بالكامل مسبقاً — لا يمكن إرجاعه مرة أخرى`
      );
    }
    if (ri.qty > maxReturnable) {
      throw new ReturnError(
        `لا يمكن إرجاع ${ri.qty} من "${saleItem.name}". ` +
        `الحد الأقصى المتاح للإرجاع: ${maxReturnable} ` +
        `(المُباع: ${soldTotal}، المُرجَع سابقاً: ${previouslyReturned})`
      );
    }

    items.push({
      productId: ri.productId,
      name: saleItem.name,
      qty: ri.qty,
      price: saleItem.price,
      cost: saleItem.cost,   // optional field added to ReturnItem in types.ts
      reason,
    });

    const currentQty = currentProductQuantities[ri.productId] ?? 0;
    stockMovements.push(
      createStockMovement(
        ri.productId,
        'return',
        ri.qty,
        currentQty,
        `مرتجع - فاتورة ${sale.invoiceNumber}: ${reason}`,
        userId,
        sale.id
      )
    );
  }

  // الاسترداد بالصافي بعد الخصومات (وإلا يرجع للعميل أكثر مما دفع)
  const totalRefundCents = items.reduce((sum, i) => {
    const netUnitCents = Math.round(calculateNetUnitPriceForProduct(sale, i.productId) * 100);
    return sum + netUnitCents * i.qty;
  }, 0);
  let totalRefund = totalRefundCents / 100;

  // الإرجاع الكامل يجب أن يسترد بالضبط ما دفعه العميل:
  // تقريب سعر الوحدة الصافي كان يترك فرق قرش (زيادة أو نقص) عن sale.total.
  const previousRefundCents = existingReturns
    .filter((ret) => ret.originalSaleId === sale.id)
    .reduce((sum, ret) => sum + Math.round((ret.totalRefund ?? 0) * 100), 0);
  if (isFullReturn(sale, alreadyReturned, items)) {
    const remainingRefundCents = Math.max(0, Math.round(sale.total * 100) - previousRefundCents);
    totalRefund = remainingRefundCents / 100;
  }

  // Build a ReturnRecord compatible with types.ts (uses originalSaleId, originalInvoiceNumber)
  // returnNumber and createdAt are assigned by the data layer (addReturnRecord)
  const returnRecord: ReturnRecord = {
    id: crypto.randomUUID(),
    returnNumber: '',                         // assigned by addReturnRecord
    originalSaleId: sale.id,
    originalInvoiceNumber: sale.invoiceNumber,
    date: toLocalDateKey(new Date()),
    items,
    totalRefund,
    createdAt: new Date().toISOString(),
  };

  const auditEntries = [
    createAuditEntry(
      userId,
      'return_processed',
      'sale',
      sale.id,
      null,
      {
        returnId: returnRecord.id,
        invoiceNumber: sale.invoiceNumber,
        totalRefund,
        reason,
        itemCount: items.length,
      }
    ),
  ];

  return { returnRecord, stockMovements, auditEntries };
}

/**
 * توزيع كمية مرتجعة على دفعات FIFO الخاصة بسطر البيع.
 *
 * المشكلة السابقة: الإرجاع السريع كان يرجّع الكمية من آخر دفعة (LIFO) في كل مرة
 * دون معرفة ما رُجع قبل ذلك، فالإرجاع الجزئي المتكرر كان يضخّم كمية آخر دفعة
 * ويتجاوز الكمية المباعة منها، بينما الدفعات الأقدم لا يُرجَع منها شيء أبدًا.
 *
 * الحل: نعتبر أن وحدات البيع خرجت بالترتيب (دفعة أولى ثم الثانية...) ونعيدها
 * بالعكس (آخر دفعة أولاً) مع إزاحة بمقدار ما رُجع سابقًا لنفس المنتج في هذه
 * الفاتورة، فيبقى مجموع ما يُرجَع لكل دفعة لا يتجاوز qtyFromBatch.
 */
export function planBatchRestoration(
  batches: ReadonlyArray<{ batchId: string; qtyFromBatch: number }>,
  alreadyReturnedQty: number,
  returnQty: number
): { batchId: string; amount: number }[] {
  const total = batches.reduce((sum, b) => sum + Math.max(0, b.qtyFromBatch), 0);
  const start = Math.min(Math.max(0, alreadyReturnedQty), total);
  const end = Math.min(start + Math.max(0, returnQty), total);
  if (end <= start) return [];

  const plan: { batchId: string; amount: number }[] = [];
  // الموضع التراكمي داخل الترتيب المعكوس (آخر دفعة أولاً)
  let cursor = 0;
  for (let i = batches.length - 1; i >= 0; i--) {
    const batchQty = Math.max(0, batches[i].qtyFromBatch);
    const batchStart = cursor;
    const batchEnd = cursor + batchQty;
    const overlap = Math.min(end, batchEnd) - Math.max(start, batchStart);
    if (overlap > 0) {
      plan.push({ batchId: batches[i].batchId, amount: overlap });
    }
    cursor = batchEnd;
  }
  return plan;
}
