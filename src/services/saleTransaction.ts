import { STORAGE_KEYS } from '@/config';
import type { CartItem, ProductSource } from '@/domain/types';
import { invalidateBatchesCache } from '@/data/batchesData';
import { invalidateSaleCache } from '@/repositories/saleRepository';
import { invalidateStockMovementCache } from '@/repositories/stockRepository';
import { invalidateAuditCache } from '@/repositories/auditRepository';

const SALE_COUNTER_KEY = 'gx_invoice_counter_sales';

const INVENTORY_KEY_BY_SOURCE: Record<ProductSource, string> = {
  mobile: STORAGE_KEYS.MOBILES,
  mobile_acc: STORAGE_KEYS.MOBILE_ACCESSORIES,
  mobile_spare: STORAGE_KEYS.MOBILE_SPARE_PARTS,
  computer: STORAGE_KEYS.COMPUTERS,
  computer_acc: STORAGE_KEYS.COMPUTER_ACCESSORIES,
  computer_spare: STORAGE_KEYS.COMPUTER_SPARE_PARTS,
  device: STORAGE_KEYS.DEVICES,
  device_acc: STORAGE_KEYS.DEVICE_ACCESSORIES,
  device_spare: STORAGE_KEYS.DEVICE_SPARE_PARTS,
  car: STORAGE_KEYS.CARS,
  car_spare: STORAGE_KEYS.CAR_SPARE_PARTS,
  car_oils: STORAGE_KEYS.CAR_OILS,
  legacy: STORAGE_KEYS.PRODUCTS,
};

const SALE_SHARED_KEYS = [
  STORAGE_KEYS.BATCHES,
  STORAGE_KEYS.SALES,
  STORAGE_KEYS.STOCK_MOVEMENTS,
  STORAGE_KEYS.AUDIT_LOGS,
  STORAGE_KEYS.WALLETS,
  STORAGE_KEYS.WALLET_TRANSACTIONS,
  STORAGE_KEYS.CUSTOMER_DEBTS,
  SALE_COUNTER_KEY,
] as const;

interface StorageSnapshot {
  values: Map<string, string | null>;
}

function canUseLocalStorageTransaction(): boolean {
  return typeof window !== 'undefined' && !window.electron?.ipcRenderer;
}

/**
 * Return the exact browser keys a sale can update. Keeping this list narrow is
 * intentional: rollback must not restore unrelated application data or change
 * the separate cross-tab sale coordination behavior.
 */
export function saleStorageKeys(cart: readonly CartItem[]): string[] {
  const keys = new Set<string>(SALE_SHARED_KEYS);
  for (const item of cart) {
    const source = item.product.source ?? 'legacy';
    keys.add(INVENTORY_KEY_BY_SOURCE[source]);
  }
  return [...keys];
}

function captureSnapshot(keys: readonly string[]): StorageSnapshot {
  const values = new Map<string, string | null>();
  for (const key of keys) {
    values.set(key, localStorage.getItem(key));
  }
  return { values };
}

function restoreSnapshot(snapshot: StorageSnapshot): string[] {
  const failures: string[] = [];

  // Remove current values first. This frees the bytes needed to restore a
  // larger pre-sale value when quota is already exhausted.
  for (const key of snapshot.values.keys()) {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      failures.push(`${key}: ${error instanceof Error ? error.message : 'remove failed'}`);
    }
  }

  for (const [key, value] of snapshot.values.entries()) {
    if (value === null) continue;
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      failures.push(`${key}: ${error instanceof Error ? error.message : 'restore failed'}`);
    }
  }

  // Repository caches are otherwise able to expose a sale/stock movement that
  // was rolled back in raw storage until the next page reload.
  invalidateBatchesCache();
  invalidateSaleCache();
  invalidateStockMovementCache();
  invalidateAuditCache();

  return failures;
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'حدث خطأ غير متوقع أثناء حفظ البيع';
}

/**
 * Execute all sale persistence steps as one browser-local transaction.
 * localStorage has no native multi-key transaction, so this provides the
 * strongest safe behavior available: exact pre-sale snapshots and rollback on
 * any failed write. Electron persistence is handled by its database bridge and
 * intentionally bypasses this browser-only snapshot layer.
 */
export async function withSaleStorageTransaction<T>(
  cart: readonly CartItem[],
  work: () => Promise<T> | T,
): Promise<T> {
  if (!canUseLocalStorageTransaction()) {
    return work();
  }

  const snapshot = captureSnapshot(saleStorageKeys(cart));
  try {
    return await work();
  } catch (error) {
    const rollbackFailures = restoreSnapshot(snapshot);
    if (rollbackFailures.length > 0) {
      throw new Error(
        `${errorMessage(error)} تعذر التراجع الكامل عن بيانات البيع بعد الفشل. أوقف إعادة المحاولة وخذ نسخة احتياطية ثم راجع البيانات. (${rollbackFailures.join('; ')})`,
      );
    }
    throw error;
  }
}
