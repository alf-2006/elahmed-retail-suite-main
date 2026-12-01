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
  return sale.items.every((line) => {
    const returned = (alreadyReturned.get(line.productId) ?? 0) + (current.get(line.productId) ?? 0);
    return returned >= line.qty;
  });
}

/**
 * متوسط سعر الوحدة الصافي بعد خصم السطر وخصم الفاتورة.
 * كان الإرجاع يحسب الاسترداد بسعر القائمة فقط، فلو على الفاتورة خصم
 * (خصم إجمالي أو خصم سطر) كان العميل يسترد أكثر مما دفعه فعلاً.
 * نوزّع خصم الفاتورة على السطور بنسبة صافي كل سطر.
 */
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
    const maxReturnable = saleItem.qty - previouslyReturned;

    if (maxReturnable <= 0) {
      throw new ReturnError(
        `تم إرجاع "${saleItem.name}" بالكامل مسبقاً — لا يمكن إرجاعه مرة أخرى`
      );
    }
    if (ri.qty > maxReturnable) {
      throw new ReturnError(
        `لا يمكن إرجاع ${ri.qty} من "${saleItem.name}". ` +
        `الحد الأقصى المتاح للإرجاع: ${maxReturnable} ` +
        `(المُباع: ${saleItem.qty}، المُرجَع سابقاً: ${previouslyReturned})`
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
    const saleItem = sale.items.find((si) => si.productId === i.productId)!;
    const netUnitCents = Math.round(calculateNetUnitPrice(sale, saleItem) * 100);
    return sum + netUnitCents * i.qty;
  }, 0);
  const totalRefund = totalRefundCents / 100;

  // Build a ReturnRecord compatible with types.ts (uses originalSaleId, originalInvoiceNumber)
  // returnNumber and createdAt are assigned by the data layer (addReturnRecord)
  const returnRecord: ReturnRecord = {
    id: crypto.randomUUID(),
    returnNumber: '',                         // assigned by addReturnRecord
    originalSaleId: sale.id,
    originalInvoiceNumber: sale.invoiceNumber,
    date: new Date().toISOString().slice(0, 10),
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
