// ============================================================
// Repositories Layer — Barrel Export
// ============================================================
export {
  getAllSales,
  getSaleById,
  saveSale,
  getSalesByDateRange,
  getActiveSales,
} from './saleRepository';
export {
  generateUniqueBarcode,
  isBarcodeDuplicate,
  getAllInventoryProducts,
  getProductById,
  getProductByBarcode,
  getAllProducts,
  saveProduct,
  updateProductQuantity,
  incrementProductQuantity,
  softDeleteProduct,
} from './productRepository';
export {
  saveAuditEntry,
  saveAuditEntries,
  getAllAuditEntries,
  getAuditByEntity,
  getAuditByUser,
} from './auditRepository';
export {
  getAllMovements,
  getMovementsByProduct,
  saveMovement,
  saveMovements,
} from './stockRepository';
