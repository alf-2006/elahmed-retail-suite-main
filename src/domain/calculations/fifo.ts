// ============================================================
// Pure FIFO calculations
// No storage, no React: callers pass the batches they loaded.
// ============================================================

import type { ProductBatch, BatchSaleResult } from '@/domain/types';

export class BatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BatchError';
  }
}

function assertPositiveIntegerQty(requestedQty: number): void {
  if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
    throw new BatchError(
      `الكمية المطلوبة يجب أن تكون رقماً موجباً. القيمة الواردة: ${requestedQty}`
    );
  }
  if (!Number.isInteger(requestedQty)) {
    throw new BatchError(
      `الكمية يجب أن تكون عدداً صحيحاً. القيمة: ${requestedQty}`
    );
  }
}

/**
 * يحسب من أي الدفعات ستُباع الكمية المطلوبة (FIFO)
 * لا يعدّل البيانات — فقط يحسب ويرجع النتيجة.
 *
 * @param batches دفعات المنتج مرتبة قديم → جديد
 */
export function planFifoSale(
  batches: ProductBatch[],
  requestedQty: number,
  overrideSalePrice?: number
): BatchSaleResult {
  assertPositiveIntegerQty(requestedQty);

  let remaining = requestedQty;
  const result: BatchSaleResult = {
    batches: [],
    totalCost: 0,
    totalProfit: 0,
  };

  for (const batch of batches) {
    if (remaining <= 0) break;

    const takeFromBatch = Math.min(remaining, batch.remainingQty);
    const actualSalePrice = overrideSalePrice !== undefined ? overrideSalePrice : batch.salePrice;
    const profit = (actualSalePrice - batch.costPrice) * takeFromBatch;

    result.batches.push({
      batchId: batch.id,
      qtyFromBatch: takeFromBatch,
      costPrice: batch.costPrice,
      salePrice: actualSalePrice,
      profit,
    });

    result.totalCost += batch.costPrice * takeFromBatch;
    result.totalProfit += profit;
    remaining -= takeFromBatch;
  }

  if (remaining > 0) {
    throw new BatchError(
      `الكمية المتاحة غير كافية. المتوفر: ${requestedQty - remaining}، المطلوب: ${requestedQty}`
    );
  }

  return result;
}

/**
 * يطبّق خصم دفعات عدة نتائج بيع على نسخة كاملة من الدفعات.
 * يرجع الدفعات المحدّثة، أو throws عند اكتشاف تعديل متزامن.
 * Race guard: يمنع البيع الزائد بين حساب السلة وتثبيت البيع.
 */
export function applyFifoCommit(
  allBatches: ProductBatch[],
  saleResults: BatchSaleResult[],
  now: string = new Date().toISOString()
): ProductBatch[] {
  const batchMap = new Map<string, ProductBatch>(allBatches.map(b => [b.id, { ...b }]));
  let modified = false;

  for (const res of saleResults) {
    for (const entry of res.batches) {
      const batch = batchMap.get(entry.batchId);
      if (!batch) {
        // Synthetic batches (`auto-<productId>`) are created for products that
        // have no purchase batches (imported stock, quick add). There is
        // nothing to deduct in storage, so they must not block the sale.
        if (entry.batchId.startsWith('auto-')) continue;
        throw new BatchError(
          `الدفعة ${entry.batchId} غير موجودة — لا يمكن إتمام البيع`
        );
      }
      const newQty = batch.remainingQty - entry.qtyFromBatch;
      if (newQty < 0) {
        throw new BatchError(
          `الكمية المتاحة في الدفعة تغيرت. ` +
          `المتوفر: ${batch.remainingQty}، المطلوب: ${entry.qtyFromBatch}. ` +
          `يرجى إعادة المحاولة.`
        );
      }
      batchMap.set(entry.batchId, {
        ...batch,
        remainingQty: newQty,
        updatedAt: now,
      });
      modified = true;
    }
  }

  return modified ? [...batchMap.values()] : allBatches;
}

/** سعر البيع الافتراضي = سعر أقدم دفعة فيها كمية */
export function activeSalePrice(batches: ProductBatch[]): number | null {
  return batches.length > 0 ? batches[0].salePrice : null;
}

/** تكلفة أقدم دفعة متاحة (للحد الأدنى للخصم) */
export function oldestCostPrice(batches: ProductBatch[]): number | null {
  return batches.length > 0 ? batches[0].costPrice : null;
}

/** عدد الدفعات المتاحة حالياً */
export function availableBatchesCount(batches: ProductBatch[]): number {
  return batches.length;
}
