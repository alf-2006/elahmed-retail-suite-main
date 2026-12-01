// ============================================================
// Batch ⇄ quantity synchronization for non-sale stock changes
// Stocktake edits and purchase invoices used to change product quantities
// without touching FIFO batches, so the next sale picked a wrong (or no)
// cost and profit was inflated. These helpers keep both in step.
// ============================================================
import type { BatchInventoryType, Product } from '@/domain/types';
import { addBatch, getBatchesForProduct, updateBatchQty } from '@/data/batchesData';
import { planFifoSale } from '@/domain/calculations/fifo';

type StockProduct = Pick<Product, 'id' | 'name' | 'source' | 'costPrice' | 'sellingPrice'>;

const SOURCE_TO_BATCH_TYPE: Record<string, BatchInventoryType> = {
  mobile: 'mobile',
  mobile_acc: 'mobile_accessory',
  mobile_spare: 'mobile_spare_part',
  computer: 'computer',
  computer_acc: 'computer_accessory',
  device: 'device',
  device_acc: 'device_accessory',
  used_device: 'used_device',
  car: 'car',
  legacy: 'warehouse',
};

export function batchTypeForProduct(product: Pick<Product, 'source'>): BatchInventoryType {
  return SOURCE_TO_BATCH_TYPE[String(product.source ?? '')] ?? 'warehouse';
}

/**
 * Adds a batch for a positive adjustment or consumes FIFO batches for a
 * negative one. Never creates a batch with zero/NaN quantity.
 */
export function adjustBatchesForStockChange(product: StockProduct, delta: number, reason: string): void {
  const rounded = Math.round(Number(delta));
  if (!Number.isFinite(rounded) || rounded === 0) return;

  if (rounded > 0) {
    addBatch({
      productId: product.id,
      inventoryType: batchTypeForProduct(product),
      productName: product.name || product.id,
      costPrice: Math.max(0, Number(product.costPrice) || 0),
      salePrice: Math.max(0, Number(product.sellingPrice) || 0),
      quantity: rounded,
      remainingQty: rounded,
      purchaseDate: new Date().toISOString(),
      supplier: '',
      notes: reason,
    });
    return;
  }

  const batches = getBatchesForProduct(product.id).filter((batch) => batch.remainingQty > 0);
  const available = batches.reduce((sum, batch) => sum + batch.remainingQty, 0);
  const toConsume = Math.min(available, -rounded);
  if (toConsume <= 0) return;

  const plan = planFifoSale(batches, toConsume, Math.max(0, Number(product.sellingPrice) || 0));
  const remainingById = new Map(batches.map((batch) => [batch.id, batch.remainingQty]));
  for (const entry of plan.batches) {
    const current = remainingById.get(entry.batchId);
    if (current === undefined) continue;
    updateBatchQty(entry.batchId, current - entry.qtyFromBatch);
    remainingById.set(entry.batchId, current - entry.qtyFromBatch);
  }
}
