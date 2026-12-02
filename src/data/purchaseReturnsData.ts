import { STORAGE_KEYS } from '@/config';
import { nextInvoiceNumber } from '@/lib/invoiceNumbering';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';
import { getBatches, updateBatchQty } from '@/data/batchesData';
import type { ProductBatch } from '@/domain/types';
import { incrementProductQuantity } from '@/repositories/productRepository';
import { addSupplierTransaction, getSuppliers } from '@/data/suppliersData';
import { recordDefaultWalletMovement } from '@/data/walletsData';
import { getPurchaseInvoices, type PurchaseInvoiceItem } from '@/data/purchaseInvoicesData';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from '@/domain/money';
import { roundMoney } from '@/domain/supplierPaymentAllocation';

const KEY = STORAGE_KEYS.PURCHASE_RETURNS;

export interface PurchaseReturnBatchAllocation {
  batchId: string;
  quantity: number;
}

export interface PurchaseReturnItem {
  purchaseItemId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  batchAllocations: PurchaseReturnBatchAllocation[];
}

export interface PurchaseReturn {
  id: string;
  returnNumber: string;
  purchaseInvoiceId: string;
  originalInvoiceNumber: string;
  supplierId?: string;
  supplierName: string;
  items: PurchaseReturnItem[];
  totalAmount: number;
  supplierDebtReduction: number;
  cashRefund: number;
  createdBy: string;
  createdAt: string;
}

type PurchaseReturnRow = Omit<Partial<PurchaseReturn>, 'items'> & {
  items?: PurchaseReturnItem[] | string;
};

let returnsCache: PurchaseReturn[] | null = null;
let pendingWalletWarnings: string[] = [];

function normalizeReturn(row: PurchaseReturnRow): PurchaseReturn {
  let items: PurchaseReturnItem[] = [];
  if (Array.isArray(row.items)) items = row.items;
  else if (typeof row.items === 'string') {
    try {
      const parsed = JSON.parse(row.items);
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      items = [];
    }
  }
  return {
    id: String(row.id ?? crypto.randomUUID()),
    returnNumber: String(row.returnNumber ?? ''),
    purchaseInvoiceId: String(row.purchaseInvoiceId ?? ''),
    originalInvoiceNumber: String(row.originalInvoiceNumber ?? ''),
    supplierId: row.supplierId ? String(row.supplierId) : undefined,
    supplierName: String(row.supplierName ?? ''),
    items: items.map((item) => ({
      purchaseItemId: String(item.purchaseItemId ?? ''),
      productId: String(item.productId ?? ''),
      productName: String(item.productName ?? ''),
      quantity: Math.max(0, Math.round(Number(item.quantity) || 0)),
      unitPrice: Math.max(0, Number(item.unitPrice) || 0),
      totalPrice: Math.max(0, Number(item.totalPrice) || 0),
      batchAllocations: Array.isArray(item.batchAllocations)
        ? item.batchAllocations.map((allocation) => ({
          batchId: String(allocation.batchId ?? ''),
          quantity: Math.max(0, Math.round(Number(allocation.quantity) || 0)),
        })).filter((allocation) => allocation.batchId && allocation.quantity > 0)
        : [],
    })),
    totalAmount: Math.max(0, Number(row.totalAmount) || 0),
    supplierDebtReduction: Math.max(0, Number(row.supplierDebtReduction) || 0),
    cashRefund: Math.max(0, Number(row.cashRefund) || 0),
    createdBy: String(row.createdBy ?? 'system'),
    createdAt: String(row.createdAt ?? new Date().toISOString()),
  };
}

function setReturnsState(rows: PurchaseReturnRow[]): void {
  returnsCache = [...rows].map(normalizeReturn).sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

function loadLocalReturns(): PurchaseReturn[] {
  const saved = getStorageItem<PurchaseReturn[]>(KEY, []);
  return Array.isArray(saved) ? saved.map(normalizeReturn) : [];
}

export function getPurchaseReturns(purchaseInvoiceId?: string): PurchaseReturn[] {
  if (hasElectronIpc()) {
    if (!returnsCache) {
      const rows = readElectronSync<PurchaseReturnRow[]>('db-sync:purchase_returns:get', []);
      setReturnsState(Array.isArray(rows) ? rows : []);
    }
  } else if (!returnsCache) {
    setReturnsState(loadLocalReturns());
  }
  const rows = returnsCache ?? [];
  return purchaseInvoiceId ? rows.filter((row) => row.purchaseInvoiceId === purchaseInvoiceId) : rows;
}

function saveReturns(rows: PurchaseReturn[]): void {
  const normalized = rows.map(normalizeReturn);
  if (hasElectronIpc()) {
    for (const row of normalized) {
      callElectronSync('db-sync:purchase_returns:upsert', {
        ...row,
        items: JSON.stringify(row.items),
      });
    }
    setReturnsState(normalized);
    emitDataChange(KEY);
    return;
  }
  setStorageItem(KEY, normalized);
  setReturnsState(normalized);
  emitDataChange(KEY);
}

export function consumePurchaseReturnWalletWarnings(): string[] {
  const warnings = pendingWalletWarnings;
  pendingWalletWarnings = [];
  return warnings;
}

function batchesForItem(item: PurchaseInvoiceItem): ProductBatch[] {
  if (!item.productId || !item.batchIds?.length) return [];
  const byId = new Map(getBatches().map((batch) => [batch.id, batch]));
  return item.batchIds.map((id) => byId.get(id)).filter((batch): batch is ProductBatch => Boolean(batch));
}

/** Returns only stock that can be proven to belong to this exact purchase line. */
export function getReturnableQuantity(item: PurchaseInvoiceItem): number {
  if (!item.productId || !item.batchIds?.length) return 0;
  const available = batchesForItem(item)
    .filter((batch) => batch.productId === item.productId)
    .reduce((sum, batch) => sum + Math.max(0, batch.remainingQty), 0);
  return Math.min(Math.max(0, item.quantity), available);
}

function planBatchAllocations(item: PurchaseInvoiceItem, quantity: number): PurchaseReturnBatchAllocation[] {
  const batches = batchesForItem(item)
    .filter((batch) => batch.productId === item.productId)
    .sort((left, right) => new Date(left.purchaseDate).getTime() - new Date(right.purchaseDate).getTime());
  let remaining = quantity;
  const allocations: PurchaseReturnBatchAllocation[] = [];
  for (const batch of batches) {
    if (remaining <= 0) break;
    const fromBatch = Math.min(remaining, Math.max(0, batch.remainingQty));
    if (fromBatch > 0) {
      allocations.push({ batchId: batch.id, quantity: fromBatch });
      remaining -= fromBatch;
    }
  }
  if (remaining > 0) throw new Error(`الكمية المتاحة للإرجاع في بند «${item.productName}» هي ${quantity - remaining} فقط`);
  return allocations;
}

export interface CreatePurchaseReturnInput {
  purchaseInvoiceId: string;
  items: Array<{ purchaseItemId: string; quantity: number }>;
  createdBy: string;
}

export async function createPurchaseReturn(input: CreatePurchaseReturnInput): Promise<PurchaseReturn> {
  const invoice = getPurchaseInvoices().find((entry) => entry.id === input.purchaseInvoiceId);
  if (!invoice) throw new Error('فاتورة الشراء غير موجودة');
  if (!Array.isArray(input.items) || input.items.length === 0) throw new Error('حدد كمية مرتجعة لبند واحد على الأقل');

  const requestedById = new Map(input.items.map((item) => [item.purchaseItemId, Math.floor(Number(item.quantity) || 0)]));
  const plannedItems: PurchaseReturnItem[] = [];
  for (const item of invoice.items) {
    const quantity = requestedById.get(item.id) ?? 0;
    if (quantity <= 0) continue;
    if (!Number.isInteger(quantity) || quantity > MAX_ITEM_QUANTITY) throw new Error(`كمية الإرجاع غير صالحة في بند «${item.productName}»`);
    const returnable = getReturnableQuantity(item);
    if (returnable <= 0) throw new Error(`لا يمكن إثبات كمية متاحة للإرجاع في بند «${item.productName}» — يلزم ربطه بفاتورة الشراء الأصلية`);
    if (quantity > returnable) throw new Error(`الكمية المتاحة للإرجاع في بند «${item.productName}» هي ${returnable} فقط`);
    const batchAllocations = planBatchAllocations(item, quantity);
    plannedItems.push({
      purchaseItemId: item.id,
      productId: item.productId as string,
      productName: item.productName,
      quantity,
      unitPrice: item.unitPrice,
      totalPrice: roundMoney(quantity * item.unitPrice),
      batchAllocations,
    });
  }
  if (plannedItems.length === 0) throw new Error('حدد كمية مرتجعة لبند واحد على الأقل');

  const totalAmount = roundMoney(plannedItems.reduce((sum, item) => sum + item.totalPrice, 0));
  if (totalAmount <= 0 || totalAmount > MAX_MONEY_AMOUNT) throw new Error('إجمالي المرتجع غير صالح');
  const previousReturns = getPurchaseReturns(invoice.id);
  const owedAlreadyReturned = previousReturns.reduce((sum, row) => sum + row.supplierDebtReduction, 0);
  const invoiceOwedAvailable = Math.max(0, roundMoney(invoice.remaining - owedAlreadyReturned));
  const supplierDebtReduction = Math.min(totalAmount, invoiceOwedAvailable);
  const cashRefund = roundMoney(totalAmount - supplierDebtReduction);

  if (supplierDebtReduction > 0) {
    const supplier = getSuppliers().find((entry) => entry.id === invoice.supplierId)
      ?? getSuppliers().find((entry) => entry.name.trim() === invoice.supplierName.trim());
    if (!supplier) throw new Error('لا يمكن تخفيض دين مورد غير مسجل — سجّل المورد أولاً');
    if (supplier.balance + 0.01 < supplierDebtReduction) throw new Error('رصيد المورد الحالي لا يكفي لتخفيض هذا المرتجع — حدّث الفاتورة ثم أعد المحاولة');
  }
  if (cashRefund > 0 && invoice.paymentMethod !== 'cash') {
    throw new Error('الجزء المدفوع من هذه الفاتورة ليس نقديًا؛ لا يمكن تسجيل رد خارجي تلقائيًا بأمان');
  }

  const now = new Date().toISOString();
  const returnRecord: PurchaseReturn = {
    id: crypto.randomUUID(),
    returnNumber: nextInvoiceNumber('return_', getPurchaseReturns().map((row) => row.returnNumber)),
    purchaseInvoiceId: invoice.id,
    originalInvoiceNumber: invoice.invoiceNumber,
    supplierId: invoice.supplierId,
    supplierName: invoice.supplierName,
    items: plannedItems,
    totalAmount,
    supplierDebtReduction,
    cashRefund,
    createdBy: input.createdBy,
    createdAt: now,
  };

  // A cash refund is a primary accounting leg. Refuse the return before touching
  // stock or supplier balance if no cash wallet can receive it.
  if (cashRefund > 0) {
    const posted = await recordDefaultWalletMovement(
      'deposit',
      cashRefund,
      `رد نقدي لمرتجع شراء ${invoice.invoiceNumber} — ${invoice.supplierName}`,
      returnRecord.id,
      'purchase_return_refund',
    );
    if (!posted) throw new Error('تعذر تسجيل رد المبلغ في الخزنة — لم يتم تنفيذ المرتجع');
  }

  for (const item of plannedItems) {
    for (const allocation of item.batchAllocations) {
      const batch = getBatches().find((entry) => entry.id === allocation.batchId);
      if (!batch || batch.remainingQty < allocation.quantity) throw new Error('تغيّرت كمية المخزون أثناء العملية — أعد المحاولة');
      updateBatchQty(batch.id, batch.remainingQty - allocation.quantity);
    }
    incrementProductQuantity(item.productId, -item.quantity);
  }
  if (supplierDebtReduction > 0) {
    const supplier = getSuppliers().find((entry) => entry.id === invoice.supplierId)
      ?? getSuppliers().find((entry) => entry.name.trim() === invoice.supplierName.trim());
    if (!supplier) throw new Error('المورد غير موجود');
    addSupplierTransaction({
      supplierId: supplier.id,
      supplierName: supplier.name,
      type: 'return',
      amount: supplierDebtReduction,
      notes: `مرتجع شراء ${invoice.invoiceNumber} — ${returnRecord.returnNumber}`,
      createdBy: input.createdBy,
      createdAt: now,
    });
  }

  saveReturns([...getPurchaseReturns(), returnRecord]);
  return returnRecord;
}

export function invalidatePurchaseReturnsCache(): void {
  returnsCache = null;
}
