// ============================================================
// ELAHMED RETAIL OS — Stock Domain Logic
// ALL stock changes MUST go through these functions
// ============================================================

import { Product, StockMovement, StockMovementType } from './types';

export class StockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StockError';
  }
}

/** Validate stock availability before any deduction */
export function validateStock(product: Product, requestedQty: number): void {
  if (requestedQty <= 0) {
    throw new StockError(`الكمية غير صحيحة: ${requestedQty}`);
  }
  if (product.quantity < requestedQty) {
    throw new StockError(
      `الكمية غير متوفرة من "${product.name}". المتاح: ${product.quantity}، المطلوب: ${requestedQty}`
    );
  }
}

/** Calculate the new quantity after a stock change. Never allows negative. */
export function calculateNewQuantity(
  currentQty: number,
  change: number
): number {
  const result = currentQty + change;
  if (result < 0) {
    throw new StockError(
      `لا يمكن أن يصبح المخزون سالبًا. الحالي: ${currentQty}، التغيير: ${change}`
    );
  }
  return result;
}

/** Create an immutable stock movement record */
export function createStockMovement(
  productId: string,
  type: StockMovementType,
  quantityChange: number,
  previousQuantity: number,
  reason: string,
  userId: string,
  referenceId: string | null = null,
  warehouseId?: string,
  allowNegative = false
): StockMovement {
  // When «منع البيع بدون مخزون» is disabled the shop accepts backorders, so the
  // resulting quantity may legitimately go negative (it shows the shortage).
  const newQuantity = allowNegative
    ? previousQuantity + quantityChange
    : calculateNewQuantity(previousQuantity, quantityChange);

  return {
    id: crypto.randomUUID(),
    productId,
    type,
    quantityChange,
    previousQuantity,
    newQuantity,
    reason,
    referenceId,
    userId,
    timestamp: new Date().toISOString(),
    warehouseId,
  };
}

/** Apply a movement to a product, returning updated product (immutable) */
export function applyStockMovement(
  product: Product,
  movement: StockMovement
): Product {
  return {
    ...product,
    quantity: movement.newQuantity,
    updatedAt: movement.timestamp,
  };
}

/** Check if product is at or below low stock threshold */
export function isLowStock(product: Product): boolean {
  return product.quantity <= 5;
}

/** Predict days until stock depletion based on daily sales rate */
export function predictDepletionDays(
  currentQty: number,
  avgDailySales: number
): number | null {
  if (avgDailySales <= 0) return null;
  return Math.floor(currentQty / avgDailySales);
}

/**
 * Return a product back to inventory.
 * If originalBatchId is provided, restores quantity to that specific batch.
 *
 * FIX NEW-07: previousQuantity must be passed by the caller — the old
 *             hardcoded 0 made every return movement show previousQty=0
 *             in the audit log, making stock history impossible to trace.
 */
export function returnProductToInventory(
  productId: string,
  quantity: number,
  currentQuantity: number,
  originalBatchId?: string
): StockMovement {
  return createStockMovement(
    productId,
    'return',
    quantity,
    currentQuantity,
    'Return product to inventory via FIFO reverse or specific batch',
    'system',
    originalBatchId
  );
}
