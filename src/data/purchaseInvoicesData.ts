// ============================================================
// Purchase Invoices Data Layer
// ============================================================

import { purchaseDue, purchaseStatus } from '@/domain/purchaseReturnCommit';
import { nextInvoiceNumber } from '@/lib/invoiceNumbering';
import { STORAGE_KEYS } from '@/config';
import { normalizePurchaseHeaderText, normalizePurchaseItemText } from '@/domain/purchaseInvoiceText';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';
import { postPurchaseInvoicePayment, reversePurchaseInvoicePayments } from '@/data/walletsData';
import { addSupplierTransaction, getSuppliers } from '@/data/suppliersData';
import { allocateSupplierPayment, roundMoney } from '@/domain/supplierPaymentAllocation';
import { getAllInventoryProducts, incrementProductQuantity } from '@/repositories/productRepository';
import { addBatch, deleteBatch } from '@/data/batchesData';
import { batchTypeForProduct } from '@/services/batchStockSync';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from '@/domain/money';
import { toLocalDateKey } from '@/domain/dateKeys';

const KEY = STORAGE_KEYS.PURCHASE_INVOICES;

/**
 * تحذيرات ترحيل دفعة فاتورة الشراء على الخزنة (فشل أو عدم وجود خزنة).
 * الصفحة بتقرأها بعد كل عملية وتعرضها للمستخدم بدل ما الخطأ يتكتب في console بس.
 */
let pendingWalletWarnings: string[] = [];

function pushWalletWarning(invoice: { invoiceNumber: string }, error?: unknown): void {
  const reason = error instanceof Error && error.message ? ` (${error.message})` : '';
  pendingWalletWarnings.push(
    `الفاتورة ${invoice.invoiceNumber}: الدفعة اتسجلت على المورد لكن لم تُسجل في الخزنة${reason} — راجع حركات الخزنة قبل إغلاق اليوم.`,
  );
}

export function consumePurchaseWalletWarnings(): string[] {
  const warnings = pendingWalletWarnings;
  pendingWalletWarnings = [];
  return warnings;
}

/**
 * مزامنة رصيد المورد مع فاتورة الشراء:
 * - الإضافة تسجل "purchase" بإجمالي الفاتورة ثم "payment" بالمدفوع مقدمًا.
 * - كل دفعة جديدة تسجل "payment" وتقلل الرصيد.
 * - حذف الفاتورة يسجل "return" بالمتبقي لإلغاء الدين غير المسدد.
 * أي خطأ في المورد لا يعطل حفظ الفاتورة نفسها.
 */
function resolveSupplierId(supplierId: string | undefined, supplierName: string): string | undefined {
  if (supplierId) return supplierId;
  const name = supplierName?.trim();
  if (!name) return undefined;
  return getSuppliers().find((supplier) => supplier.name.trim() === name)?.id;
}

/**
 * دفعة نقدية على فاتورة شراء لازم تتسجل على مورد معروف، وإلا الخزنة تنقص
 * ورصيد المورد ما يتحركش — فرق مش هيتصلح تلقائيًا بعدين. نرفض قبل أي تعديل
 * بدل ما نسجّل نص الحركة ونكتشف المشكلة وقت المراجعة.
 */
export function assertSupplierTrackable(supplierId: string | undefined, supplierName: string): string {
  const resolvedId = resolveSupplierId(supplierId, supplierName);
  if (!resolvedId || !getSuppliers().some((supplier) => supplier.id === resolvedId)) {
    throw new Error(`المورد "${supplierName?.trim() || 'بدون اسم'}" غير مسجل في قائمة الموردين — سجّله أولاً ثم أعد إدخال الفاتورة حتى يتزامن رصيده مع الخزنة`);
  }
  return resolvedId;
}

function syncSupplierBalance(
  supplierId: string | undefined,
  supplierName: string,
  type: 'purchase' | 'payment' | 'return',
  amount: number,
  createdBy: string,
  notes: string,
): boolean {
  const resolvedId = resolveSupplierId(supplierId, supplierName);
  if (!Number.isFinite(amount) || amount <= 0) return true;
  const supplierExists = resolvedId
    ? getSuppliers().some((supplier) => supplier.id === resolvedId)
    : false;
  if (!resolvedId || !supplierExists) {
    // مورد نصي غير مسجل: لا نختلق دينًا على مورد آخر بنفس الاسم
    console.warn(`Purchase invoice supplier "${supplierName}" is not a registered supplier — balance not tracked`);
    return false;
  }
  try {
    addSupplierTransaction({
      supplierId: resolvedId,
      supplierName,
      type,
      amount: roundMoney(amount),
      notes,
      createdBy,
      createdAt: new Date().toISOString(),
    });
    return true;
  } catch (error) {
    console.error('Failed to sync supplier balance for purchase invoice', error);
    throw error;
  }
}

export interface PurchaseInvoiceItem {
  id: string;
  /** معرف المنتج في المخزون عند ربط البند بصنف مخزّن */
  productId?: string;
  productName: string;
  category?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  notes?: string;
  /** FIFO batches created from this line (deleted when the invoice is deleted). */
  batchIds?: string[];
}

export type InvoiceStatus = 'draft' | 'confirmed' | 'partial' | 'paid';
export type PaymentMethod = 'cash' | 'card' | 'wallet' | 'bank' | 'credit';

export interface PurchaseInvoice {
  id: string;
  invoiceNumber: string;
  supplierId?: string;
  supplierName: string;
  invoiceDate: string;
  totalAmount: number;
  paidAmount: number;
  remaining: number;
  paymentMethod: PaymentMethod;
  items: PurchaseInvoiceItem[];
  status: InvoiceStatus;
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface PurchaseInvoiceItemRow {
  id?: string;
  productId?: string;
  productName?: string;
  category?: string | null;
  quantity?: number | null;
  unitPrice?: number | null;
  totalPrice?: number | null;
  notes?: string | null;
  batchIds?: string[] | null;
}

interface PurchaseInvoiceRow {
  id?: string;
  invoiceNumber?: string;
  supplierId?: string | null;
  supplierName?: string;
  invoiceDate?: string;
  totalAmount?: number | null;
  paidAmount?: number | null;
  remaining?: number | null;
  paymentMethod?: PaymentMethod | null;
  items?: PurchaseInvoiceItemRow[];
  status?: InvoiceStatus | null;
  notes?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

let invoicesCache: PurchaseInvoice[] | null = null;

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function deriveStatus(totalAmount: number, paidAmount: number): InvoiceStatus {
  if (paidAmount <= 0) return 'confirmed';
  if (paidAmount >= totalAmount) return 'paid';
  return 'partial';
}

function sortInvoices(invoices: PurchaseInvoice[]): PurchaseInvoice[] {
  return [...invoices].sort(
    (left, right) => right.invoiceDate.localeCompare(left.invoiceDate) || right.invoiceNumber.localeCompare(left.invoiceNumber),
  );
}

function normalizeItem(row: PurchaseInvoiceItemRow): PurchaseInvoiceItem {
  return normalizePurchaseItemText({
    id: String(row.id ?? crypto.randomUUID()),
    productId: row.productId ? String(row.productId) : undefined,
    productName: String(row.productName ?? '').trim(),
    category: row.category ? String(row.category) : undefined,
    quantity: Math.max(0, toNumber(row.quantity)),
    unitPrice: toNumber(row.unitPrice),
    totalPrice: toNumber(row.totalPrice),
    notes: row.notes ? String(row.notes) : undefined,
    batchIds: Array.isArray(row.batchIds) ? row.batchIds.map(String).filter(Boolean) : undefined,
  });
}

function normalizeInvoice(row: PurchaseInvoiceRow): PurchaseInvoice {
  const totalAmount = toNumber(row.totalAmount);
  const paidAmount = Math.min(totalAmount, toNumber(row.paidAmount));
  const returns = hasElectronIpc()
    ? readElectronSync<Array<{ purchaseInvoiceId: string; supplierDebtReduction: number }>>('db-sync:purchase_returns:get', [])
    : getStorageItem<Array<{ purchaseInvoiceId: string; supplierDebtReduction: number }>>(STORAGE_KEYS.PURCHASE_RETURNS, []);
  const returned = returns.filter(entry => entry.purchaseInvoiceId === row.id).reduce((sum, entry) => sum + toNumber(entry.supplierDebtReduction), 0);
  const remaining = purchaseDue(totalAmount, paidAmount, returned);
  return normalizePurchaseHeaderText({
    id: String(row.id ?? crypto.randomUUID()),
    invoiceNumber: String(row.invoiceNumber ?? ''),
    supplierId: row.supplierId ? String(row.supplierId) : undefined,
    supplierName: String(row.supplierName ?? '').trim(),
    invoiceDate: String(row.invoiceDate ?? toLocalDateKey(new Date())),
    totalAmount,
    paidAmount,
    remaining,
    paymentMethod: (row.paymentMethod ?? 'cash') as PaymentMethod,
    items: Array.isArray(row.items) ? row.items.map(normalizeItem) : [],
    status: returned > 0 ? purchaseStatus(remaining, paidAmount) : (row.status ?? deriveStatus(totalAmount, paidAmount)) as InvoiceStatus,
    notes: row.notes ? String(row.notes) : undefined,
    createdBy: String(row.createdBy ?? 'system'),
    createdAt: String(row.createdAt ?? new Date().toISOString()),
    updatedAt: String(row.updatedAt ?? row.createdAt ?? new Date().toISOString()),
  });
}

function setInvoicesState(invoices: PurchaseInvoice[]): void {
  invoicesCache = sortInvoices(invoices.map(normalizeInvoice));
}

function loadLocalInvoices(): PurchaseInvoice[] {
  const saved = getStorageItem<PurchaseInvoice[]>(KEY, []);
  return sortInvoices((Array.isArray(saved) ? saved : []).map(normalizeInvoice));
}

function refreshElectronInvoices(): PurchaseInvoice[] {
  const rows = readElectronSync<PurchaseInvoiceRow[]>('db-sync:purchase_invoices:get', []);
  const rowsArray = Array.isArray(rows) ? rows : [];
  setInvoicesState(rowsArray.map(normalizeInvoice));
  return invoicesCache ?? [];
}

export function getPurchaseInvoices(): PurchaseInvoice[] {
  if (hasElectronIpc()) {
    return refreshElectronInvoices();
  }

  const invoices = loadLocalInvoices();
  setInvoicesState(invoices);
  return invoicesCache ?? [];
}

function saveInvoices(invoices: PurchaseInvoice[]): void {
  const normalized = sortInvoices(invoices.map(normalizeInvoice));
  if (hasElectronIpc()) {
    const current = new Map(getPurchaseInvoices().map(invoice => [invoice.id, invoice]));
    for (const invoice of normalized) {
      if (JSON.stringify(current.get(invoice.id)) === JSON.stringify(invoice)) continue;
      if (!callElectronSync('db-sync:purchase_invoices:update', invoice.id, invoice)) throw new Error('تعذر حفظ ربط فاتورة الشراء');
    }
    setInvoicesState(normalized);
    emitDataChange(KEY);
    return;
  }
  setStorageItem(KEY, normalized);
  setInvoicesState(normalized);
  emitDataChange(KEY);
}

function getNextInvoiceNumber(invoices: PurchaseInvoice[]): string {
  return nextInvoiceNumber('purchase', invoices.map((invoice) => invoice.invoiceNumber));
}

function applyPurchaseStock(invoice: PurchaseInvoice, direction: 1 | -1): void {
  const products = direction === 1
    ? new Map(getAllInventoryProducts().map((product) => [product.id, product]))
    : new Map();
  const createdBatches = new Map<string, string[]>();

  for (const item of invoice.items) {
    if (!item.productId || item.quantity <= 0) continue;

    // حذف الفاتورة يسحب دفعاتها تحديداً (وليس أي دفعة أخرى لنفس المنتج)
    if (direction === -1) {
      for (const batchId of item.batchIds ?? []) {
        try { deleteBatch(batchId); } catch (error) {
          console.error('Failed to remove purchase batch', batchId, error);
        }
      }
    }

    try {
      incrementProductQuantity(item.productId, direction * item.quantity);
    } catch (error) {
      console.error('Failed to update stock for purchase invoice item', item.productId, error);
    }

    // كل سطر شراء لازم يكون دفعة FIFO بتكلفته هو، وإلا البيع يحسب ربحاً وهمياً.
    if (direction === 1) {
      const product = products.get(item.productId);
      try {
        const batch = addBatch({
          productId: item.productId,
          inventoryType: batchTypeForProduct(product ?? { source: undefined }),
          productName: item.productName || product?.name || item.productId,
          costPrice: Math.max(0, Number(item.unitPrice) || 0),
          salePrice: Math.max(0, Number(product?.sellingPrice) || 0),
          quantity: item.quantity,
          remainingQty: item.quantity,
          purchaseDate: invoice.invoiceDate || new Date().toISOString(),
          supplier: invoice.supplierName,
          notes: `فاتورة شراء ${invoice.invoiceNumber}`,
        });
        createdBatches.set(item.id, [batch.id]);
      } catch (error) {
        console.error('Failed to create FIFO batch for purchase invoice item', item.productId, error);
      }
    }
  }

  if (direction === 1 && createdBatches.size > 0) {
    try {
      saveInvoices(getPurchaseInvoices().map((saved) => saved.id !== invoice.id ? saved : {
        ...saved,
        items: saved.items.map((item) => createdBatches.has(item.id)
          ? { ...item, batchIds: [...(item.batchIds ?? []), ...(createdBatches.get(item.id) ?? [])] }
          : item),
      }));
    } catch (error) {
      console.error('Failed to save purchase batch ids', error);
    }
  }
}

/** حدود المبالغ والكميات: فاتورة بترليون جنيه أو كمية 1e15 كانت بتتحفظ وتخرب مستحقات الموردين. */
function validatePurchaseInvoiceAmounts(
  data: Pick<PurchaseInvoice, 'totalAmount' | 'paidAmount' | 'items'>,
): void {
  const total = Number(data.totalAmount);
  if (!Number.isFinite(total) || total <= 0 || total > MAX_MONEY_AMOUNT) {
    throw new Error(`إجمالي الفاتورة يجب أن يكون بين صفر و${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م`);
  }
  const paid = Number(data.paidAmount);
  if (!Number.isFinite(paid) || paid < 0 || paid > total) {
    throw new Error('المبلغ المدفوع يجب أن يكون بين صفر وإجمالي الفاتورة');
  }
  for (const item of data.items ?? []) {
    const quantity = Number(item.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isInteger(quantity) || quantity > MAX_ITEM_QUANTITY) {
      throw new Error(`الكمية غير صالحة في البند "${item.productName}" — الحد الأقصى ${MAX_ITEM_QUANTITY.toLocaleString('en-US')}`);
    }
    const unitPrice = Number(item.unitPrice);
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > MAX_MONEY_AMOUNT) {
      throw new Error(`سعر الوحدة غير صالح في البند "${item.productName}" — الحد الأقصى ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م`);
    }
  }
}

export function addPurchaseInvoice(
  data: Omit<PurchaseInvoice, 'id' | 'invoiceNumber' | 'remaining' | 'status' | 'createdAt' | 'updatedAt'>,
): PurchaseInvoice {
  validatePurchaseInvoiceAmounts(data);
  if (data.paidAmount > 0) {
    assertSupplierTrackable(data.supplierId, data.supplierName);
  }
  if (hasElectronIpc()) {
    const saved = callElectronSync<PurchaseInvoiceRow>('db-sync:purchase_invoices:add', data);
    const invoice = normalizeInvoice(saved ?? {
      ...data,
      id: crypto.randomUUID(),
      invoiceNumber: '',
      remaining: Math.max(0, data.totalAmount - data.paidAmount),
      status: deriveStatus(data.totalAmount, data.paidAmount),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const invoices = refreshElectronInvoices();
    emitDataChange(KEY);
    syncSupplierBalance(data.supplierId, data.supplierName, 'purchase', data.totalAmount, data.createdBy, `فاتورة شراء ${invoice.invoiceNumber}`);
    syncSupplierBalance(data.supplierId, data.supplierName, 'payment', data.paidAmount, data.createdBy, `دفعة أولى فاتورة شراء ${invoice.invoiceNumber}`);
    void postPurchaseInvoicePayment(invoice, data.paidAmount)
      .then((posted) => {
        if (invoice.paymentMethod === 'cash' && data.paidAmount > 0 && !posted) {
          pushWalletWarning(invoice);
        }
      })
      .catch((error) => {
        console.error('Failed to post purchase invoice payment to wallet', error);
        pushWalletWarning(invoice, error);
      });
    applyPurchaseStock(invoice, 1);
    return invoices.find((item) => item.id === invoice.id) ?? invoice;
  }

  const all = getPurchaseInvoices();
  const invoiceNumber = getNextInvoiceNumber(all);
  const remaining = data.totalAmount - data.paidAmount;
  const status = deriveStatus(data.totalAmount, data.paidAmount);
  const invoice = normalizeInvoice({
    ...data,
    id: crypto.randomUUID(),
    invoiceNumber,
    remaining,
    status,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  // رصيد المورد يتزامن قبل حفظ الفاتورة: لو فشل ماينفعش نسيب فاتورة
  // محفوظة بدون أثر على حساب المورد (الخزنة بتترحّل بعد كده فقط).
  syncSupplierBalance(invoice.supplierId, invoice.supplierName, 'purchase', invoice.totalAmount, invoice.createdBy, `فاتورة شراء ${invoice.invoiceNumber}`);
  syncSupplierBalance(invoice.supplierId, invoice.supplierName, 'payment', invoice.paidAmount, invoice.createdBy, `دفعة أولى فاتورة شراء ${invoice.invoiceNumber}`);
  saveInvoices([...all, invoice]);
  void postPurchaseInvoicePayment(invoice, invoice.paidAmount)
    .then((posted) => {
      if (invoice.paymentMethod === 'cash' && invoice.paidAmount > 0 && !posted) {
        pushWalletWarning(invoice);
      }
    })
    .catch((error) => {
      console.error('Failed to post purchase invoice payment to wallet', error);
      pushWalletWarning(invoice, error);
    });
  applyPurchaseStock(invoice, 1);
  return getPurchaseInvoices().find((item) => item.id === invoice.id) ?? invoice;
}

export function updatePurchaseInvoice(id: string, data: Partial<PurchaseInvoice>): void {
  const before = getPurchaseInvoices().find((invoice) => invoice.id === id);
  const linkedReturns = hasElectronIpc()
    ? readElectronSync<Array<{ purchaseInvoiceId: string }>>('db-sync:purchase_returns:get', [])
    : getStorageItem<Array<{ purchaseInvoiceId: string }>>(STORAGE_KEYS.PURCHASE_RETURNS, []);
  if (linkedReturns.some(row => row.purchaseInvoiceId === id) && Object.keys(data).some(key => key !== 'paidAmount')) throw new Error('لا يمكن تعديل مصدر مرتجع شراء مسجل؛ يُسمح بالسداد فقط');
  if (hasElectronIpc()) {
    callElectronSync('db-sync:purchase_invoices:update', id, data);
    refreshElectronInvoices();
    emitDataChange(KEY);
    syncSupplierUpdateDeltas(before, getPurchaseInvoices().find((invoice) => invoice.id === id));
    return;
  }

  saveInvoices(getPurchaseInvoices().map((invoice) => {
    if (invoice.id !== id) return invoice;
    const updated = normalizeInvoice({ ...invoice, ...data, updatedAt: new Date().toISOString() });
    updated.status = purchaseStatus(updated.remaining, updated.paidAmount);
    return updated;
  }));
  syncSupplierUpdateDeltas(before, getPurchaseInvoices().find((invoice) => invoice.id === id));
}

/** تعديل فاتورة شراء موجودة كان لا يحرّك رصيد المورد إطلاقًا — الآن نرسل الفروق فقط. */
function syncSupplierUpdateDeltas(before: PurchaseInvoice | undefined, after: PurchaseInvoice | undefined): void {
  if (!before || !after) return;
  const totalDelta = roundMoney(after.totalAmount - before.totalAmount);
  const paidDelta = roundMoney(after.paidAmount - before.paidAmount);
  if (Math.abs(totalDelta) > 0.005) {
    syncSupplierBalance(
      after.supplierId ?? before.supplierId,
      after.supplierName,
      totalDelta > 0 ? 'purchase' : 'return',
      Math.abs(totalDelta),
      after.createdBy,
      `تعديل إجمالي فاتورة شراء ${after.invoiceNumber}`,
    );
  }
  if (Math.abs(paidDelta) > 0.005) {
    syncSupplierBalance(
      after.supplierId ?? before.supplierId,
      after.supplierName,
      paidDelta > 0 ? 'payment' : 'purchase',
      Math.abs(paidDelta),
      after.createdBy,
      paidDelta > 0
        ? `دفعة فاتورة شراء ${after.invoiceNumber}`
        : `إلغاء جزء من مدفوع فاتورة شراء ${after.invoiceNumber}`,
    );
  }
}

export interface ApplyPaymentOptions {
  /** عند false يتولى المتصل تسجيل حركة الخزنة (مثل سداد شامل لعدة فواتير). */
  postToWallet?: boolean;
}

export function applyPayment(
  id: string,
  amount: number,
  options: ApplyPaymentOptions = {},
): PurchaseInvoice | undefined {
  const postToWallet = options.postToWallet !== false;
  const before = getPurchaseInvoices().find((item) => item.id === id);
  const normalizedAmount = roundMoney(Number(amount));
  if (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) {
    throw new Error('أدخل مبلغ دفعة أكبر من صفر');
  }
  if (!before) throw new Error('فاتورة الشراء غير موجودة');
  assertSupplierTrackable(before.supplierId, before.supplierName);
  if (normalizedAmount > before.remaining + 0.005) {
    throw new Error(`المبلغ أكبر من المتبقي على الفاتورة (${before.remaining.toLocaleString('en-US')} ج.م)`);
  }
  amount = normalizedAmount;
  if (hasElectronIpc()) {
    if (!callElectronSync('db-sync:purchase_invoices:applyPayment', id, amount)) throw new Error('تعذر حفظ دفعة فاتورة الشراء');
    refreshElectronInvoices();
    emitDataChange(KEY);
    const after = getPurchaseInvoices().find((item) => item.id === id);
    if (before && after) {
      syncSupplierBalance(after.supplierId, after.supplierName, 'payment', after.paidAmount - before.paidAmount, after.createdBy, `دفعة فاتورة شراء ${after.invoiceNumber}`);
      if (postToWallet) {
        const delta = after.paidAmount - before.paidAmount;
        void postPurchaseInvoicePayment(after, delta)
          .then((posted) => {
            if (after.paymentMethod === 'cash' && delta > 0 && !posted) pushWalletWarning(after);
          })
          .catch((error) => {
            console.error('Failed to post purchase invoice payment to wallet', error);
            pushWalletWarning(after, error);
          });
      }
    }
    return after;
  }

  const invoice = getPurchaseInvoices().find((item) => item.id === id);
  if (!invoice) return undefined;
  // updatePurchaseInvoice يزامن فرق رصيد المورد بنفسه، فلا نكرر الخصم
  updatePurchaseInvoice(id, { paidAmount: Math.min(invoice.paidAmount + amount, invoice.totalAmount) });
  const updated = getPurchaseInvoices().find((item) => item.id === id);
  if (updated && postToWallet) {
    const delta = updated.paidAmount - invoice.paidAmount;
    void postPurchaseInvoicePayment(updated, delta)
      .then((posted) => {
        if (updated.paymentMethod === 'cash' && delta > 0 && !posted) pushWalletWarning(updated);
      })
      .catch((error) => {
        console.error('Failed to post purchase invoice payment to wallet', error);
        pushWalletWarning(updated, error);
      });
  }
  return updated;
}

export function deletePurchaseInvoice(id: string): void {
  const linkedReturns = hasElectronIpc()
    ? readElectronSync<Array<{ purchaseInvoiceId?: string }>>('db-sync:purchase_returns:get', [])
    : getStorageItem<Array<{ purchaseInvoiceId?: string }>>(STORAGE_KEYS.PURCHASE_RETURNS, []);
  if (Array.isArray(linkedReturns) && linkedReturns.some((row) => row.purchaseInvoiceId === id)) {
    throw new Error('لا يمكن حذف فاتورة شراء لها مرتجع مسجل — حفاظًا على رابط المراجعة والمخزون');
  }
  const removed = getPurchaseInvoices().find((invoice) => invoice.id === id);
  if (removed && removed.paidAmount > 0) {
    void reversePurchaseInvoicePayments(removed).catch((error) =>
      console.error('Failed to reverse purchase invoice payments', error),
    );
  }
  if (removed) {
    syncSupplierBalance(removed.supplierId, removed.supplierName, 'return', removed.remaining, removed.createdBy, `حذف فاتورة شراء ${removed.invoiceNumber}`);
    applyPurchaseStock(removed, -1);
  }
  if (hasElectronIpc()) {
    callElectronSync('db-sync:purchase_invoices:delete', id);
    refreshElectronInvoices();
    emitDataChange(KEY);
    return;
  }

  saveInvoices(getPurchaseInvoices().filter((invoice) => invoice.id !== id));
}

export function getTotalUnpaid(): number {
  return getPurchaseInvoices()
    .filter((invoice) => invoice.status !== 'paid')
    .reduce((sum, invoice) => sum + invoice.remaining, 0);
}

export function getInvoicesBySupplier(supplierId: string): PurchaseInvoice[] {
  return getPurchaseInvoices().filter((invoice) => invoice.supplierId === supplierId);
}

export interface SupplierPaymentInput {
  supplierId: string;
  supplierName: string;
  amount: number;
  createdBy: string;
  createdAt?: string;
}

export interface SupplierPaymentResult {
  paid: number;
  allocatedToInvoices: number;
  openingBalancePaid: number;
  allocations: { invoiceId: string; invoiceNumber?: string; amount: number }[];
  /** مرجع حركة الخزنة: فاتورة واحدة إن وُجدت وإلا المورد نفسه. */
  walletReference: string;
}

/**
 * تسجيل دفعة من صفحة الموردين:
 * - تُوزع على فواتير الشراء غير المسددة (الأقدم أولاً) فتقل متبقياتها.
 * - أي جزء لا يقابله فاتورة يُسجل كدفعة على رصيد المورد الافتتاحي.
 * - لا تُسجل حركة الخزنة هنا؛ المتصل يسجل حركة واحدة بالمبلغ الكامل.
 */
export function recordSupplierPayment(input: SupplierPaymentInput): SupplierPaymentResult {
  const supplier = getSuppliers().find((item) => item.id === input.supplierId);
  if (!supplier) throw new Error('المورد غير موجود');
  const amount = roundMoney(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('أدخل مبلغ أكبر من صفر');
  if (amount > MAX_MONEY_AMOUNT) throw new Error(`الحد الأقصى للمبلغ ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م`);
  if (amount > supplier.balance + 0.01) throw new Error('المبلغ المدفوع أكبر من المستحق للمورد');

  const invoices = getInvoicesBySupplier(input.supplierId)
    .filter((invoice) => invoice.remaining > 0.005)
    .map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      createdAt: invoice.createdAt,
      remaining: invoice.remaining,
    }));
  const plan = allocateSupplierPayment(invoices, Math.min(amount, supplier.balance));

  let allocated = 0;
  for (const allocation of plan.allocations) {
    applyPayment(allocation.invoiceId, allocation.amount, { postToWallet: false });
    allocated = roundMoney(allocated + allocation.amount);
  }
  const remainder = roundMoney(amount - allocated);
  if (remainder > 0.005) {
    addSupplierTransaction({
      supplierId: input.supplierId,
      supplierName: input.supplierName,
      type: 'payment',
      amount: remainder,
      createdBy: input.createdBy,
      createdAt: input.createdAt ?? new Date().toISOString(),
      notes: 'سداد رصيد افتتاحي للمورد',
    });
  }
  return {
    paid: amount,
    allocatedToInvoices: allocated,
    openingBalancePaid: remainder > 0.005 ? remainder : 0,
    allocations: plan.allocations,
    walletReference: plan.allocations.length === 1 ? plan.allocations[0].invoiceId : input.supplierId,
  };
}

if (typeof window !== 'undefined') window.addEventListener('storage', () => { invoicesCache = null; });
