import type { InstallmentDeliveryAccounting, Product, StockMovement } from '@/domain/types';
import { validateStock } from '@/domain/stock';
import { calculateFIFOSale, bulkCommitFIFOSales, type BatchSaleResult } from '@/services/batchService';
import { getBatchesForProduct, updateBatchQty } from '@/data/batchesData';
import { getAllMovements, saveMovements } from '@/repositories/stockRepository';
import { getAllInventoryProducts, updateProductQuantity } from '@/repositories/productRepository';

export interface InstallmentDeliveryPlan {
  accounting: InstallmentDeliveryAccounting;
  stockMovement: StockMovement;
  fifoResult: BatchSaleResult;
  productId: string;
}

function money(value: number): number {
  return Math.max(0, Math.round(value * 100) / 100);
}

/** Plans without mutating stock. This is safe to run before the contract save. */
export function planInstallmentDelivery(
  product: Product,
  contractId: string,
  employeeId: string,
  merchandiseSellingPrice: number,
): InstallmentDeliveryPlan {
  validateStock(product, 1);
  let fifoResult: BatchSaleResult;
  try {
    fifoResult = calculateFIFOSale(product.id, 1, merchandiseSellingPrice);
  } catch {
    fifoResult = {
      batches: [{
        batchId: `auto-${product.id}`,
        qtyFromBatch: 1,
        costPrice: money(product.costPrice),
        salePrice: money(merchandiseSellingPrice),
        profit: money(merchandiseSellingPrice - product.costPrice),
      }],
      totalCost: money(product.costPrice),
      totalProfit: money(merchandiseSellingPrice - product.costPrice),
    };
  }

  const stockIssueReference = `installment-delivery:${contractId}`;
  const stockMovement: StockMovement = {
    id: crypto.randomUUID(),
    productId: product.id,
    type: 'sale',
    quantityChange: -1,
    previousQuantity: product.quantity,
    newQuantity: product.quantity - 1,
    reason: `تسليم بضاعة بعقد أجل (${contractId})`,
    referenceId: contractId,
    userId: employeeId,
    timestamp: new Date().toISOString(),
    warehouseId: product.warehouseId,
  };

  return {
    productId: product.id,
    fifoResult,
    stockMovement,
    accounting: {
      productId: product.id,
      merchandiseSellingPrice: money(merchandiseSellingPrice),
      fifoCost: money(fifoResult.totalCost),
      fifoBatches: fifoResult.batches,
      stockIssueReference,
      stockIssueStatus: 'issued',
      deliveredAt: stockMovement.timestamp,
    },
  };
}

/** Applies a planned delivery once. Repeated clicks cannot duplicate its movement. */
export function applyInstallmentDelivery(plan: InstallmentDeliveryPlan): void {
  const alreadyIssued = getAllMovements().some((movement) => movement.referenceId === plan.stockMovement.referenceId
    && movement.type === 'sale'
    && movement.reason.includes('عقد أجل'));
  if (alreadyIssued) return;

  bulkCommitFIFOSales([plan.fifoResult]);
  updateProductQuantity(plan.productId, plan.stockMovement.newQuantity);
  saveMovements([plan.stockMovement]);
}

/** Restores only a delivery recorded by this service; legacy contracts are not upgraded. */
export function restoreInstallmentDelivery(accounting: InstallmentDeliveryAccounting, contractId: string, employeeId: string): void {
  const productId = accounting.productId;
  const referenceId = contractId;
  const existingRestore = getAllMovements().some((movement) => movement.referenceId === referenceId && movement.type === 'return');
  if (existingRestore) return;

  for (const batch of accounting.fifoBatches) {
    if (!batch.batchId.startsWith('auto-')) {
      const stored = getBatchesForProduct(productId || '').find((item) => item.id === batch.batchId);
      if (stored) updateBatchQty(batch.batchId, stored.remainingQty + batch.qtyFromBatch);
    }
  }

  const product = productId ? getAllInventoryProducts().find((item) => item.id === productId) : undefined;
  if (!product) return;
  updateProductQuantity(product.id, product.quantity + 1);
  saveMovements([{
    id: crypto.randomUUID(),
    productId: product.id,
    type: 'return',
    quantityChange: 1,
    previousQuantity: product.quantity,
    newQuantity: product.quantity + 1,
    reason: `استرجاع بضاعة بعد إلغاء عقد أجل (${contractId})`,
    referenceId,
    userId: employeeId,
    timestamp: new Date().toISOString(),
    warehouseId: product.warehouseId,
  }]);
}
