// ============================================================
// ELAHMED RETAIL OS — Sale Service
// Orchestrates sale flow: validation → stock → audit → record
// ============================================================

import { voidReasonError } from '@/domain/voidReason';
import { MAX_MONEY_AMOUNT } from '@/domain/money';
import { tenderedAmountError } from '@/domain/cashChange';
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
import { formatInvoiceNumber, getInvoiceNumbering, maxInvoiceSequence } from '@/lib/invoiceNumbering';
import { callElectronSync, hasElectronIpc } from '@/lib/electronDataBridge';
import { readBrowserSalesSource } from '@/lib/saleIntegrity';
import { STORAGE_KEYS } from '@/config';
import { getReturnsBySaleId } from '@/data/returnsData';
import { assertSaleLicense } from '@/data/licenseData';

// ============================================================
// Sequential sales numbering: configured prefix/padding + confirmed highwater.
// POS serializes checkout; SQLite UNIQUE remains the final collision boundary.
// This is not a reservation or an atomic checkout transaction.
// ============================================================


export function generateInvoiceNumber(): string {
  const counterKey = 'gx_invoice_counter_sales';
  const numbering = getInvoiceNumbering('sales');
  let stored: number;
  let highwater: number;
  try {
    const value = Number(localStorage.getItem(counterKey) || 0);
    stored = Number.isSafeInteger(value) && value > 0 ? value : 0;
    if (hasElectronIpc()) {
      // gx_sales_v2 is only a settings copy on desktop, NOT relational sales.
      // Include all dates/statuses, but only digits after the active prefix.
      const confirmed = callElectronSync<{ prefix: string; sequence: number }>(
        'db-sync:sales:invoiceHighwater', numbering.prefix,
      );
      if (!confirmed || confirmed.prefix !== numbering.prefix
          || !Number.isSafeInteger(confirmed.sequence) || confirmed.sequence < 0) throw new Error('Unconfirmed highwater');
      highwater = confirmed.sequence;
    } else {
      const current = readBrowserSalesSource(STORAGE_KEYS.SALES);
      const rows = current.length > 0 ? current : readBrowserSalesSource(STORAGE_KEYS.SALES_LEGACY);
      highwater = maxInvoiceSequence('sales', rows.map(row => row.invoiceNumber), numbering);
    }
  } catch {
    throw new Error('تعذر تأكيد مصدر ترقيم الفواتير — راجع سجل المبيعات قبل إتمام البيع.');
  }
  // The counter may be ahead (generated-but-unsaved receipts); never rewind it.
  const sequence = Math.max(stored, highwater) + 1;
  if (!Number.isSafeInteger(sequence)) {
    throw new Error('تعذر تأكيد مصدر ترقيم الفواتير — الرقم التسلسلي تجاوز الحد الآمن.');
  }
  const candidate = formatInvoiceNumber('sales', sequence, numbering);
  try {
    localStorage.setItem(counterKey, String(sequence));
  } catch (error) {
    // The counter is part of the sale's durable identity. Do not continue with
    // a receipt whose sequence was not persisted: after a reload the same
    // number could be generated again if the sale itself is later rolled back.
    throw new Error(
      error instanceof DOMException && error.name === 'QuotaExceededError'
        ? 'تعذر حفظ عداد الفاتورة بسبب امتلاء مساحة التخزين.'
        : 'تعذر حفظ عداد الفاتورة — راجع مساحة التخزين وسجل المبيعات قبل إعادة المحاولة.',
    );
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
  amountTenderedOrCommitBatches?: number | boolean,
  commitBatches = true,
): SaleResult {
  const amountTendered = typeof amountTenderedOrCommitBatches === 'number' ? amountTenderedOrCommitBatches : undefined;
  const shouldCommitBatches = typeof amountTenderedOrCommitBatches === 'boolean' ? amountTenderedOrCommitBatches : commitBatches;
  // Validate invoice discount - must be non-negative
  if (invoiceDiscount < 0) {
    throw new Error('خصم الفاتورة لا يمكن أن يكون سالباً');
  }
  if (paymentMethod === 'credit' && (!customerId || customerId === '__cash__' || !customerName?.trim())) {
    throw new Error('اختَر عميلاً مسجلاً قبل تسجيل البيع الآجل');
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

  // The minute-level UI poll is not a commit authorization. Payment may have
  // waited for a checkout lock across expiry or a storage failure. Re-read now,
  // before batch reads/dedupe, invoice allocation, FIFO or downstream money writes.
  assertSaleLicense();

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

  // 3. Commit FIFO changes to batches. Electron commits this inside its
  // database transaction; browser commits it inside the storage journal.
  if (shouldCommitBatches) bulkCommitFIFOSales(fifoResults);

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
