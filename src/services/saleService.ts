// ============================================================
// ELAHMED RETAIL OS — Sale Service
// Orchestrates sale flow: validation → stock → audit → record
// ============================================================

import { voidReasonError } from '@/domain/voidReason';
import { MAX_MONEY_AMOUNT } from '@/domain/money';
import { tenderedAmountError } from '@/domain/cashChange';
import { restoreBatchQty } from '@/data/batchesData';
import { CartItem, PaymentMethod, Product, Sale, StockMovement } from '@/domain/types';
import { buildSaleRecord, calcCartTotals } from '@/domain/sale';
import { validateStock, createStockMovement } from '@/domain/stock';
/** «منع البيع بدون مخزون» setting — enabled by default. */
export function isStockBlockEnabled(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.APP_SETTINGS);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed?.blockSaleWithoutStock !== false;
  } catch {
    return true;
  }
}
import { createAuditEntry, createVoidAudit } from '@/domain/audit';
import { calculateFIFOSale, bulkCommitFIFOSales, BatchSaleResult } from '@/services/batchService';
import { getBatchesForProduct } from '@/data/batchesData';
import { planFifoSale } from '@/domain/calculations/fifo';
import { formatInvoiceNumber, maxInvoiceSequence } from '@/lib/invoiceNumbering';
import { getStorageItem } from '@/lib/localStorageHelper';
import { STORAGE_KEYS } from '@/config';
import { getReturnsBySaleId } from '@/data/returnsData';

// ============================================================
// INVOICE NUMBER GENERATOR V2
// Collision-safe, lock-free, multi-tab compatible
// Format: INV-YYYY-MM-DD-HHMMSS-SSS-XXXXXXXX
// - Timestamp: microsecond precision (date component)
// - Random suffix: 8 hex chars = 2^32 combinations per ms
// - No locks, no busy waiting, practically collision-free
// ============================================================


export function generateInvoiceNumber(): string {
  const counterKey = 'gx_invoice_counter_sales';
  let stored = 0;
  try {
    stored = Number(localStorage.getItem(counterKey) || 0) || 0;
  } catch {
    stored = 0;
  }
  const existing = getStorageItem<Array<{ invoiceNumber?: string }>>(STORAGE_KEYS.SALES, [])
    .map((row) => row?.invoiceNumber)
    .filter((value): value is string => Boolean(value));
  // Prefix/padding come from Settings → Invoice numbering (default ACC-000001).
  // The persisted counter keeps numbers unique even when several invoices are
  // generated before any of them is saved (rapid POS sales, tests).
  let sequence = Math.max(stored, maxInvoiceSequence('sales', existing)) + 1;
  const used = new Set(existing);
  let candidate = formatInvoiceNumber('sales', sequence);
  while (used.has(candidate)) {
    sequence += 1;
    candidate = formatInvoiceNumber('sales', sequence);
  }
  try {
    localStorage.setItem(counterKey, String(sequence));
  } catch {
    /* ignore quota errors — الرقم ما زال فريدًا داخل الجلسة */
  }
  return candidate;
}


export interface SaleResult {
  sale: Sale;
  stockMovements: StockMovement[];
  auditEntries: ReturnType<typeof createAuditEntry>[];
}

/** Process a complete sale with full validation */
export function processSale(
  cart: CartItem[],
  invoiceDiscount: number,
  paymentMethod: PaymentMethod,
  employeeId: string,
  employeeName: string,
  customerId?: string,
  customerName?: string,
  amountTendered?: number
): SaleResult {
  // Validate invoice discount - must be non-negative
  if (invoiceDiscount < 0) {
    throw new Error('خصم الفاتورة لا يمكن أن يكون سالباً');
  }

  // حد القيمة المالية: لو تجاوزنا MAX_MONEY_AMOUNT على مستوى الصنف أو الفاتورة
  // نرفض الحفظ برسالة واضحة بدلاً من تخزين رقم مشوه أو حذف سطر بصمت.
  const moneyLimitLabel = MAX_MONEY_AMOUNT.toLocaleString('en-US');
  let cartSubtotal = 0;
  for (const item of cart) {
    const lineTotal = Number(item.qty) * Number(item.product.sellingPrice);
    if (!Number.isFinite(lineTotal) || lineTotal < 0 || lineTotal > MAX_MONEY_AMOUNT) {
      throw new Error(`إجمالي الصنف "${item.product.name}" تجاوز الحد الأقصى ${moneyLimitLabel} ج.م`);
    }
    cartSubtotal += lineTotal;
  }
  if (!Number.isFinite(cartSubtotal) || cartSubtotal > MAX_MONEY_AMOUNT) {
    throw new Error(`إجمالي الفاتورة تجاوز الحد الأقصى ${moneyLimitLabel} ج.م — قلل الكميات قبل الحفظ`);
  }

  // Revalidate cash at the commit boundary, not only in PaymentStep.
  // Compute the net total from the cart; a UI total can be stale. Older callers
  // without a tender amount imply exact payment. Reject before invoice/FIFO writes.
  if (paymentMethod === 'cash') {
    const total = calcCartTotals(cart, invoiceDiscount).total;
    const tendered = amountTendered === undefined ? total : amountTendered;
    const error = tenderedAmountError(tendered, total);
    if (error) throw new Error(error);
    if (tendered < 0 || tendered < total) {
      throw new Error('المبلغ المدفوع غير كافٍ لإتمام البيع');
    }
  }

  // 1. Validate stock for all items (unless «منع البيع بدون مخزون» is disabled in settings)
  if (isStockBlockEnabled()) {
    for (const item of cart) {
      validateStock(item.product, item.qty);
    }
  }

  // Calculate FIFO for all items — with fallback when no batches exist
  const fifoResults: BatchSaleResult[] = [];
  let totalFifoCost = 0;

  for (const item of cart) {
    let result: BatchSaleResult;
    try {
      // FIX: Calculate net unit price to ensure batch profit isn't inflated by ignoring line discounts
      const netUnitPrice = Math.max(0, (item.product.sellingPrice * item.qty - (item.lineDiscount || 0)) / item.qty);
      // Try FIFO from batches first
      result = calculateFIFOSale(item.product.id, item.qty, netUnitPrice);
    } catch {
      // ── No / partial batches fallback ───────────────────────────────
      // Products without purchase batches (imported stock, quick add) are sold
      // from their own quantity record. If some batches do exist but do not
      // cover the whole quantity, consume them FIFO first and only treat the
      // remainder as a synthetic `auto-` batch.
      const costPerUnit = item.product.costPrice ?? 0;
      const netUnitPrice = Math.max(0, (item.product.sellingPrice * item.qty - (item.lineDiscount || 0)) / item.qty);
      const existingBatches = getBatchesForProduct(item.product.id);
      const availableInBatches = existingBatches.reduce((sum, b) => sum + b.remainingQty, 0);
      const fromBatchesQty = Math.min(availableInBatches, item.qty);

      let batches: BatchSaleResult['batches'] = [];
      let totalCost = 0;
      let totalProfit = 0;

      if (fromBatchesQty > 0) {
        const partial = planFifoSale(existingBatches, fromBatchesQty, netUnitPrice);
        batches = [...partial.batches];
        totalCost += partial.totalCost;
        totalProfit += partial.totalProfit;
      }

      const remainder = item.qty - batches.reduce((sum, b) => sum + b.qtyFromBatch, 0);
      if (remainder > 0) {
        const profit = (netUnitPrice - costPerUnit) * remainder;
        batches.push({
          batchId: `auto-${item.product.id}`,
          qtyFromBatch: remainder,
          costPrice: costPerUnit,
          salePrice: netUnitPrice,
          profit,
        });
        totalCost += costPerUnit * remainder;
        totalProfit += profit;
      }

      result = { batches, totalCost, totalProfit };
    }
    fifoResults.push(result);
    totalFifoCost += result.totalCost;
  }

  // 2. Build sale record with profit calculations using FIFO data
  const invoiceNumber = generateInvoiceNumber();
  const sale = buildSaleRecord(cart, invoiceDiscount, paymentMethod, employeeName, invoiceNumber, fifoResults, customerId, customerName);

  // Profit/cost is inherently generated inside buildSaleRecord via fifoResults now,
  // but we can ensure marginPct is neat.
  sale.marginPct = sale.total > 0 ? Math.round((sale.grossProfit / sale.total) * 1000) / 10 : 0;

  // 3. Commit FIFO changes to batches
  bulkCommitFIFOSales(fifoResults);

  // 4. Create stock movements for each item
  const stockMovements = cart.map(item =>
    createStockMovement(
      item.product.id,
      'sale',
      -item.qty,
      item.product.quantity,
      `Sale ${invoiceNumber}`,
      employeeId,
      sale.id,
      item.product.warehouseId,
      !isStockBlockEnabled()
    )
  );

  // 5. Create audit entry
  const auditEntries = [
    createAuditEntry(
      employeeId,
      'sale_completed',
      'sale',
      sale.id,
      null,
      {
        invoiceNumber,
        total: sale.total,
        grossProfit: sale.grossProfit,
        marginPct: sale.marginPct,
        itemCount: cart.length,
      }
    ),
  ];

  return { sale, stockMovements, auditEntries };
}

/** Void a sale — reason is mandatory, admin only */
export function voidSale(
  sale: Sale,
  reason: string,
  userId: string,
  currentProducts: Record<string, Product | undefined>
): {
  voidedSale: Sale;
  auditEntry: ReturnType<typeof createVoidAudit>;
  stockMovements: StockMovement[];
} {
  if (sale.voidedAt) {
    throw new Error('الفاتورة ملغاة بالفعل');
  }
  const trimmedReason = reason.trim();
  const reasonError = voidReasonError(trimmedReason);
  if (reasonError) {
    throw new Error(reasonError);
  }

  // حماية من الاسترداد المزدوج: فاتورة عليها مرتجع لا يمكن إلغاؤها بالكامل،
  // لأن الإلغاء يعيد كامل المبلغ إلى الخزنة ويُرجع كل الكميات للمخزن مرة أخرى.
  if (getReturnsBySaleId(sale.id).length > 0) {
    throw new Error('لا يمكن إلغاء فاتورة عليها مرتجعات مسجلة — استخدم صفحة المرتجعات لإرجاع الباقي');
  }

  const voidedSale: Sale = {
    ...sale,
    voidedAt: new Date().toISOString(),
    voidReason: trimmedReason,
    voidedBy: userId,
  };

  const validatedItems = sale.items.map((item) => {
    const currentProduct = currentProducts[item.productId];
    if (!currentProduct) {
      throw new Error(`لا يمكن إلغاء الفاتورة لأن الصنف "${item.name}" لم يعد موجودًا في المخزون`);
    }

    return { item, currentProduct };
  });

  const stockMovements = validatedItems.map(({ item, currentProduct }) =>
    createStockMovement(
      item.productId,
      'return',
      item.qty,
      currentProduct.quantity,
      `Void sale ${sale.invoiceNumber}: ${trimmedReason}`,
      userId,
      sale.id,
      currentProduct.warehouseId ?? item.warehouseId
    )
  );

  validatedItems.forEach(({ item }) => {
    if (item.batches?.length) {
      item.batches.forEach((batch) => restoreBatchQty(batch.batchId, batch.qtyFromBatch));
    }
  });

  const auditEntry = createVoidAudit(userId, sale.id, trimmedReason);

  return { voidedSale, auditEntry, stockMovements };
}

/** Mark an invoice as deleted (keeps sequence but invalidates it) */
export function deleteInvoice(
  sale: Sale,
  reason: string,
  userId: string
): {
  deletedSale: Sale;
  auditEntry: ReturnType<typeof createAuditEntry>;
} {
  if (sale.status === 'deleted') {
    throw new Error('Invoice is already deleted');
  }

  const deletedSale: Sale = {
    ...sale,
    status: 'deleted',
    voidedAt: new Date().toISOString(),
    voidReason: reason.trim(),
    voidedBy: userId,
  };

  const auditEntry = createAuditEntry(userId, 'sale_voided', 'sale', sale.id, null, {
    invoiceNumber: sale.invoiceNumber,
    reason: reason.trim() // Audit logs record the deleted invoice number
  });

  return { deletedSale, auditEntry };
}

/**
 * Mark an invoice as fully returned WITHOUT deleting it.
 *
 * Deleting the invoice used to erase the sale from every past period, so a
 * return in December silently rewrote January's sales and profit. Keeping the
 * invoice as `returned` lets reports show the sale and its refund in their
 * real periods (net zero overall) and keeps the invoice searchable.
 */
export function markInvoiceReturned(
  sale: Sale,
  returnRecordId: string,
  userId: string
): {
  returnedSale: Sale;
  auditEntry: ReturnType<typeof createAuditEntry>;
} {
  if (sale.status === 'deleted') {
    throw new Error('لا يمكن تسجيل مرتجع على فاتورة محذوفة');
  }
  const returnedSale: Sale = {
    ...sale,
    status: 'returned',
    returnedAt: new Date().toISOString(),
    returnRecordId,
  };
  const auditEntry = createAuditEntry(userId, 'sale_returned', 'sale', sale.id, null, {
    invoiceNumber: sale.invoiceNumber,
    returnRecordId,
  });
  return { returnedSale, auditEntry };
}

/** Get cart totals — delegates to pure domain function */
export function getCartTotals(cart: CartItem[], invoiceDiscount: number) {
  return calcCartTotals(cart, invoiceDiscount);
}
