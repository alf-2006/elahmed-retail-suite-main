// ============================================================
// Batch Logic — pure re-exports of FIFO calculations
// Storage-backed wrappers live in src/services/batchService.ts
// ============================================================

export {
  BatchError,
  planFifoSale,
  applyFifoCommit,
  activeSalePrice,
  oldestCostPrice,
  availableBatchesCount,
} from './calculations/fifo';
export type { BatchSaleResult } from './types';
