import { STORAGE_KEYS } from '@/config';
import type { CartItem, ProductSource } from '@/domain/types';
import { invalidateBatchesCache } from '@/data/batchesData';
import { invalidateSaleCache } from '@/repositories/saleRepository';
import { invalidateStockMovementCache } from '@/repositories/stockRepository';
import { invalidateAuditCache } from '@/repositories/auditRepository';
import { beginSaleWrites, finishSaleWrites, rollbackSaleWrites, writeSaleStorage } from '@/lib/saleWriteJournal';

const INVENTORY_KEY_BY_SOURCE: Record<ProductSource, string> = {
  mobile: STORAGE_KEYS.MOBILES, mobile_acc: STORAGE_KEYS.MOBILE_ACCESSORIES,
  mobile_spare: STORAGE_KEYS.MOBILE_SPARE_PARTS, computer: STORAGE_KEYS.COMPUTERS,
  computer_acc: STORAGE_KEYS.COMPUTER_ACCESSORIES, computer_spare: STORAGE_KEYS.COMPUTER_SPARE_PARTS,
  device: STORAGE_KEYS.DEVICES, device_acc: STORAGE_KEYS.DEVICE_ACCESSORIES,
  device_spare: STORAGE_KEYS.DEVICE_SPARE_PARTS, car: STORAGE_KEYS.CARS,
  car_spare: STORAGE_KEYS.CAR_SPARE_PARTS, car_oils: STORAGE_KEYS.CAR_OILS, legacy: STORAGE_KEYS.PRODUCTS,
};
export function saleStorageKeys(cart: readonly CartItem[]): string[] {
  return [...new Set([
    STORAGE_KEYS.BATCHES, STORAGE_KEYS.SALES, STORAGE_KEYS.STOCK_MOVEMENTS,
    STORAGE_KEYS.AUDIT_LOGS, STORAGE_KEYS.WALLETS, STORAGE_KEYS.WALLET_TRANSACTIONS,
    STORAGE_KEYS.CUSTOMER_DEBTS,
    'gx_invoice_counter_sales', STORAGE_KEYS.CURRENT_CART, 'gx_invoice_discount',
    ...cart.map(item => INVENTORY_KEY_BY_SOURCE[item.product.source ?? 'legacy']),
  ])];
}

/** Guards recovery against other writers. Cross-tab serialization is #246's dependency. */
export async function withSaleStorageTransaction<T>(cart: readonly CartItem[], work: () => Promise<T> | T): Promise<T> {
  if (typeof window === 'undefined' || window.electron?.ipcRenderer) return work();
  await beginSaleWrites(saleStorageKeys(cart));
  try {
    const result = await work();
    // Clear the durable draft before acknowledging completion, not in a React effect.
    writeSaleStorage(STORAGE_KEYS.CURRENT_CART, '[]');
    writeSaleStorage('gx_invoice_discount', '0');
    finishSaleWrites();
    return result;
  } catch (error) {
    const failures = rollbackSaleWrites();
    invalidateBatchesCache();
    invalidateSaleCache();
    invalidateStockMovementCache();
    invalidateAuditCache();
    if (failures.length) {
      const message = error instanceof Error ? error.message : 'فشل حفظ البيع';
      throw new Error(`${message} لم نغيّر بيانات العمليات الأخرى. تعذر التراجع الكامل؛ أوقف إعادة المحاولة وخذ نسخة احتياطية وراجع البيانات. (${failures.join('; ')})`);
    }
    throw error;
  }
}
