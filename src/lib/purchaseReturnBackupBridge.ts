import { callElectronSync, hasElectronIpc } from './electronDataBridge';
export const PURCHASE_RETURN_BACKUP_FIELD = 'purchaseReturnData';
export function readPurchaseReturnBackup(): unknown {
  if (!hasElectronIpc()) return undefined;
  const result = callElectronSync<{ success: boolean; data?: unknown; error?: string }>('db-sync:purchase_returns:backup');
  if (!result?.success || !result.data) throw new Error(result?.error || 'تعذر نسخ بيانات مرتجع الشراء الفعلية');
  return result.data;
}
export function restorePurchaseReturnBackup(data: unknown): boolean {
  if (!hasElectronIpc()) throw new Error('نسخة SQLite تحتاج قناة قاعدة البيانات؛ لا يمكن استعادتها كبيانات شاشة');
  const result = callElectronSync<{ success: boolean; error?: string }>('db-sync:purchase_returns:restore-backup', data);
  if (!result?.success) throw new Error(result?.error || 'تعذر استعادة بيانات مرتجع الشراء');
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
  window.dispatchEvent(new CustomEvent('local-storage', { detail: { key: null } }));
  return true;
}
