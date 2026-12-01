// ============================================================
// ELAHMED RETAIL OS — Quick return (from the sales list)
// Registers a partial return: restores stock + FIFO batches, writes the
// stock movements and audit entries, saves the return record AND posts the
// refund to the default wallet (cash leaves the drawer when you refund).
// ============================================================
import type { Sale, SaleItem } from '@/domain/types';
import { addReturnRecord, getReturnsBySaleId, getReturnedQuantitiesBySaleId } from '@/data/returnsData';
import {
  calculateAlreadyReturnedQty,
  isFullReturn,
  planBatchRestoration,
  processReturn,
} from '@/domain/returns';
import { restoreBatchQty } from '@/data/batchesData';
import { recordSaleRefund } from '@/data/walletsData';
import { saveMovements } from '@/repositories/stockRepository';
import { saveAuditEntries } from '@/repositories/auditRepository';
import { updateProductQuantity, getAllInventoryProducts } from '@/repositories/productRepository';
import { toLocalDateKey } from '@/domain/dateKeys';

export interface QuickReturnLine {
  productId: string;
  name: string;
  soldQty: number;
  price: number;
  returnQty: number;
  reason: string;
  batches?: SaleItem['batches'];
}

export interface QuickReturnResult {
  /** إجمالي المبلغ المسترد نقدًا. */
  totalRefund: number;
  /** هل تم خصم الاسترداد من الخزنة فعلاً؟ */
  walletPosted: boolean;
  /** هل رجعت كل كميات الفاتورة بعد هذا الإرجاع؟ */
  fullyReturned: boolean;
  /** معرف سجل المرتجع المحفوظ (لتسجيله على الفاتورة كمرتجعة بالكامل). */
  returnRecordId: string;
}

/** كمية كل منتج يمكن إرجاعها فعلاً (المباع ناقص ما رُجع سابقًا). */
export function availableReturnQty(saleId: string, productId: string, soldQty: number): number {
  const already = getReturnedQuantitiesBySaleId(saleId)[productId] ?? 0;
  return Math.max(0, soldQty - already);
}

/**
 * ينفذ الإرجاع السريع بالكامل. يُرمى خطأ إذا لم تكن هناك كمية صالحة للإرجاع.
 */
export async function registerQuickReturn(params: {
  sale: Sale;
  lines: QuickReturnLine[];
  reason: string;
  processedBy: string;
  returnDate?: string;
}): Promise<QuickReturnResult> {
  const { sale, lines, reason, processedBy } = params;
  const returnDate = params.returnDate ?? toLocalDateKey(new Date());
  const toReturn = lines.filter((line) => line.returnQty > 0);
  if (toReturn.length === 0) {
    throw new Error('حدد كمية مرتجعة لمنتج واحد على الأقل');
  }

  const inventoryProducts = getAllInventoryProducts();
  const currentProductQuantities = Object.fromEntries(inventoryProducts.map((p) => [p.id, p.quantity]));

  // Fraud guard: fetch existing returns for this sale before calling processReturn
  const existingReturns = getReturnsBySaleId(sale.id);
  const { returnRecord, stockMovements, auditEntries } = processReturn(
    sale,
    toReturn.map((line) => ({ productId: line.productId, qty: line.returnQty })),
    reason,
    processedBy,
    currentProductQuantities,
    existingReturns,
  );

  // الاسترداد أولاً: لو فشل تسجيله في الخزنة نوقف العملية بالكامل قبل ما نرجّع
  // البضاعة ونكتب سجل مرتجع بدون فلوس خارجة من الدرج.
  let walletPosted = false;
  try {
    walletPosted = await recordSaleRefund(sale, returnRecord.totalRefund);
  } catch (error) {
    console.error('Failed to post quick return refund to wallet', error);
    throw new Error('تعذر تسجيل مبلغ الاسترداد في الخزنة — لم يتم تنفيذ المرتجع ولم يتغير أي شيء');
  }

  toReturn.forEach((line) => {
    if (line.batches && line.batches.length > 0) {
      // الكمية المرتجعة سابقًا لنفس المنتج: بها نعرف أي وحدات من الدفعات
      // ترجع الآن، وإلا كان كل إرجاع جزئي يرجّع من آخر دفعة من جديد.
      const already = calculateAlreadyReturnedQty(sale.id, existingReturns).get(line.productId) ?? 0;
      const plan = planBatchRestoration(line.batches, already, line.returnQty);
      plan.forEach((entry) => restoreBatchQty(entry.batchId, entry.amount));
    }
  });

  saveMovements(stockMovements);
  saveAuditEntries(auditEntries);
  stockMovements.forEach((movement) => updateProductQuantity(movement.productId, movement.newQuantity));
  const savedReturn = addReturnRecord({
    originalInvoiceNumber: sale.invoiceNumber,
    originalSaleId: sale.id,
    date: returnDate,
    items: toReturn.map((line) => ({
      productId: line.productId,
      name: line.name,
      qty: line.returnQty,
      price: line.price,
      reason: line.reason,
    })),
    totalRefund: returnRecord.totalRefund,
    reason,
    processedBy,
  });
  // لو رجعت كل كميات الفاتورة، لازم تتعلّم كمرتجعة بالكامل زي صفحة المرتجعات،
  // وإلا تفضل ظاهرة في المبيعات والوردية ولوحة التحكم كأنها فاتورة سليمة.
  const fullyReturned = isFullReturn(
    sale,
    calculateAlreadyReturnedQty(sale.id, getReturnsBySaleId(sale.id)),
    [],
  );

  return {
    totalRefund: returnRecord.totalRefund,
    walletPosted,
    fullyReturned,
    returnRecordId: savedReturn.id,
  };
}
