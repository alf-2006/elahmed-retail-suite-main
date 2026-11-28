// ============================================================
// Batch service — storage-backed FIFO operations
// Domain stays pure (src/domain/calculations/fifo.ts);
// this service loads/saves batches and delegates the math.
// ============================================================

import {
  getBatchesForProduct,
  updateBatchQty,
  getBatches,
  saveBatches,
  invalidateBatchesCache,
} from '@/data/batchesData';
import {
  BatchError,
  planFifoSale,
  applyFifoCommit,
  activeSalePrice,
  oldestCostPrice,
  availableBatchesCount,
} from '@/domain/calculations/fifo';
import type { ProductBatch, BatchSaleResult } from '@/domain/types';

export { BatchError };
export type { BatchSaleResult };

/** يحسب توزيع الكمية على دفعات المنتج (FIFO) دون تعديل التخزين. */
export function calculateFIFOSale(
  productId: string,
  requestedQty: number,
  overrideSalePrice?: number
): BatchSaleResult {
  return planFifoSale(getBatchesForProduct(productId), requestedQty, overrideSalePrice);
}

/** خصم نتيجة بيع محسوبة مسبقًا من دفعات محمّلة مسبقًا. */
export function commitFIFOSaleFromBatches(
  saleResult: BatchSaleResult,
  loadedBatches: ProductBatch[]
): void {
  for (const entry of saleResult.batches) {
    const batch = loadedBatches.find(b => b.id === entry.batchId);
    if (batch) {
      updateBatchQty(entry.batchId, batch.remainingQty - entry.qtyFromBatch);
    }
  }
}

/** خصم عدة نتائج بيع في كتابة واحدة مع حماية من التعديل المتزامن. */
export function bulkCommitFIFOSales(saleResults: BatchSaleResult[]): void {
  invalidateBatchesCache();
  const allBatches = getBatches() as ProductBatch[];
  const updated = applyFifoCommit(allBatches, saleResults);
  if (updated !== allBatches) saveBatches(updated);
}

export function getActiveSalePrice(productId: string): number | null {
  return activeSalePrice(getBatchesForProduct(productId));
}

export function getOldestCostPrice(productId: string): number | null {
  return oldestCostPrice(getBatchesForProduct(productId));
}

export function getAvailableBatchesCount(productId: string): number {
  return availableBatchesCount(getBatchesForProduct(productId));
}
