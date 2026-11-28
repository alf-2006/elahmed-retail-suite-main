// ============================================================
// Domain Layer — Barrel Export
// Import everything domain-related from here
// ============================================================

// Types
export type {
    UserRole, User, Product, CartItem, PaymentMethod, SaleItem, Sale,
    StockMovementType, StockMovement, AuditAction, AuditEntry, DiscountRule,
    PriceHistoryEntry, BatchInventoryType, ProductBatch, BatchSaleResult,
    MobileDeviceType, MobileItem, MobileAccessory,
} from './types';

// Sale domain
export { buildSaleRecord, calcLineTotal, calcLineCost, calcCartTotals, SaleError } from './sale';

// Discount domain
export { validateLineDiscount, validateInvoiceDiscount, getDiscountLimits, detectAbnormalDiscounts, DiscountError } from './discount';

// Stock domain
export { validateStock, calculateNewQuantity, createStockMovement, applyStockMovement, isLowStock, predictDepletionDays, StockError } from './stock';

// Batch FIFO domain
export { BatchError, planFifoSale, applyFifoCommit, activeSalePrice, oldestCostPrice, availableBatchesCount } from './calculations/fifo';

// Returns domain
export { processReturn, ReturnError, calculateAlreadyReturnedQty } from './returns';
// ReturnRecord and ReturnItem types are exported from types barrel above

// Audit domain
export { createAuditEntry } from './audit';

// Product domain — calcProductMarginPct avoids clash with money.ts calcMarginPct
export { validatePricing, calcMarginPct as calcProductMarginPct, filterProducts, findByBarcode, generateBarcode, ProductError } from './product';

// Pure financial calculations and sales analytics
export * from './calculations';
