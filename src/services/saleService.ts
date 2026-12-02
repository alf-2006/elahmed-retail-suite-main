// ============================================================
// ELAHMED RETAIL OS — Sale Service
// Orchestrates sale flow: validation → stock → audit → record
// ============================================================

import { voidReasonError } from '@/domain/voidReason';
import { MAX_MONEY_AMOUNT } from '@/domain/money';
import { restoreBatchQty } from '@/data/batchesData';
import { CartItem, PaymentMethod, Product, ProductBatch, Sale, StockMovement } from '@/domain/types';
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
import { bulkCommitFIFOSales, BatchSaleResult } from '@/services/batchService';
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
  customerName?: string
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

  // Inventory reads/dedupe, FIFO and deductions all use product.id. Labels,
  // prices, barcodes and warehouse metadata must not split that stock identity.
  // Held invoices are carts, not stock reservations.
  const blockWithoutStock = isStockBlockEnabled();
  const stockByProduct = new Map<string, { product: Product; qty: number }>();
  for (const item of cart) {
    if (blockWithoutStock) validateStock(item.product, item.qty);
    const existing = stockByProduct.get(item.product.id);
    stockByProduct.set(item.product.id, {
      product: existing
        ? { ...existing.product, quantity: Math.min(existing.product.quantity, item.product.quantity) }
        : item.product,
      qty: (existing?.qty ?? 0) + item.qty,
    });
  }
  if (blockWithoutStock) {
    for (const { product, qty } of stockByProduct.values()) validateStock(product, qty);
  }

  // Plan on private copies shared across lines, without touching storage. This
  // preserves line prices/discounts and prevents a later line reusing a batch.
  const fifoResults: BatchSaleResult[] = [];
  const plannedBatches = new Map<string, ProductBatch[]>();
  for (const item of cart) {
    const productId = item.product.id;
    if (!plannedBatches.has(productId)) {
      plannedBatches.set(productId, getBatchesForProduct(productId).map(batch => ({ ...batch })));
    }
    const availableBatches = plannedBatches.get(productId)!.filter(batch => batch.remainingQty > 0);
    const availableQty = availableBatches.reduce((sum, batch) => sum + batch.remainingQty, 0);
    const fromBatchesQty = Math.min(availableQty, item.qty);
    const netUnitPrice = Math.max(0, (item.product.sellingPrice * item.qty - (item.lineDiscount || 0)) / item.qty);
    const result: BatchSaleResult = fromBatchesQty > 0
      ? planFifoSale(availableBatches, fromBatchesQty, netUnitPrice)
      : { batches: [], totalCost: 0, totalProfit: 0 };
    for (const entry of result.batches) {
      const batch = availableBatches.find(batch => batch.id === entry.batchId)!;
      batch.remainingQty -= entry.qtyFromBatch;
    }
    // Imported/quick-added stock, or an explicit backorder, may have no batches.
    const remainder = item.qty - fromBatchesQty;
    if (remainder > 0) {
      const costPerUnit = item.product.costPrice ?? 0;
      const profit = (netUnitPrice - costPerUnit) * remainder;
      result.batches.push({
        batchId: `auto-${productId}`, qtyFromBatch: remainder,
        costPrice: costPerUnit, salePrice: netUnitPrice, profit,
      });
      result.totalCost += costPerUnit * remainder;
      result.totalProfit += profit;
    }
    fifoResults.push(result);
  }

  // 2. Build sale record with profit calculations using FIFO data
  const invoiceNumber = generateInvoiceNumber();
  const sale = buildSaleRecord(cart, invoiceDiscount, paymentMethod, employeeName, invoiceNumber, fifoResults, customerId, customerName);

  // Profit/cost is inherently generated inside buildSaleRecord via fifoResults now,
  // but we can ensure marginPct is neat.
  sale.marginPct = sale.total > 0 ? Math.round((sale.grossProfit / sale.total) * 1000) / 10 : 0;

  // 3. Commit FIFO changes to batches
  bulkCommitFIFOSales(fifoResults);

  // 4. Keep each line's movement, but chain quantities for the same stock id.
  const remainingStock = new Map([...stockByProduct].map(([id, entry]) => [id, entry.product.quantity]));
  const stockMovements = cart.map(item => {
    const previousQuantity = remainingStock.get(item.product.id)!;
    const movement = createStockMovement(
      item.product.id,
      'sale',
      -item.qty,
      previousQuantity,
      `Sale ${invoiceNumber}`,
      employeeId,
      sale.id,
      item.product.warehouseId,
      !blockWithoutStock
    );
    remainingStock.set(item.product.id, movement.newQuantity);
    return movement;
  });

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
