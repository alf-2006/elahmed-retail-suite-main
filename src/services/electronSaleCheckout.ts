import type { CartItem } from '@/domain/types';
import type { SaleResult } from './saleService';
import { SALE_RECOVERY_KEY } from '@/lib/saleWriteJournal';
import { invalidateBatchesCache } from '@/data/batchesData';
import { invalidateSaleCache } from '@/repositories/saleRepository';
import { invalidateStockMovementCache } from '@/repositories/stockRepository';
import { invalidateAuditCache } from '@/repositories/auditRepository';

export function assertElectronSaleReady(): void {
  const ipc = window.electron!.ipcRenderer;
  const status = ipc.sendSync('db-sync:checkout:status') as { ok?: boolean; recovery?: unknown } | null;
  if (status?.ok !== true || status.recovery != null) {
    throw new Error('توجد عملية بيع سابقة تحتاج مراجعة. أوقف إعادة المحاولة وافحص الفاتورة والخزنة.');
  }
}

export function saveElectronCheckout(result: SaleResult, cart: readonly CartItem[], allowOversell: boolean): string | undefined {
  const ipc = window.electron!.ipcRenderer;
  if (ipc.sendSync('store-set', SALE_RECOVERY_KEY, { saleId: result.sale.id, invoiceNumber: result.sale.invoiceNumber }) !== true) {
    throw new Error('تعذر إنشاء سجل تعافي البيع؛ لم نبدأ حفظ الفاتورة.');
  }
  let reply: { ok?: boolean; saleId?: string; error?: string } | undefined;
  try {
    reply = ipc.sendSync('db-sync:checkout:commit', {
      ...result, sources: Object.fromEntries(cart.map(item => [item.product.id, item.product.source ?? 'legacy'])), allowOversell,
    }) as typeof reply;
  } catch {
    // An IPC transport error is not proof the SQLite transaction failed.
  }
  if (reply?.ok === false) {
    ipc.sendSync('store-delete', SALE_RECOVERY_KEY);
    throw new Error(reply.error ?? 'فشلت معاملة البيع؛ لم تُحفظ الفاتورة أو الخزنة.');
  }
  let warning: string | undefined;
  if (reply?.ok !== true || reply.saleId !== result.sale.id) {
    const rows = ipc.sendSync('db-sync:sales:get') as Array<{ id: string }> | null;
    if (!Array.isArray(rows) || !rows.some(row => row.id === result.sale.id)) {
      throw new Error('نتيجة الحفظ غير مؤكدة؛ أوقف إعادة المحاولة وافحص الفاتورة والخزنة. احتفظنا بسجل التعافي.');
    }
    warning = 'الفاتورة محفوظة؛ تعذر إقرار الاتصال. لا تعاود بيع السلة نفسها.';
  }
  // The desktop commit includes invoice, FIFO, stock, audit, cash, and draft
  // disposal. A later UI/print error must not be reported as total sale failure.
  let recoveryClosed = false;
  try { recoveryClosed = ipc.sendSync('store-delete', SALE_RECOVERY_KEY) === true; } catch { /* committed already */ }
  if (!recoveryClosed) {
    warning = 'تم حفظ البيع، لكن سجل التعافي يحتاج مراجعة قبل البيع التالي. لا تعاود هذه الفاتورة.';
  }
  invalidateBatchesCache();
  invalidateSaleCache();
  invalidateStockMovementCache();
  invalidateAuditCache();
  return warning;
}
