// ============================================================
// Purchase Invoices Data Layer
// ============================================================

import { nextInvoiceNumber } from '@/lib/invoiceNumbering';
import { STORAGE_KEYS } from '@/config';
import { normalizePurchaseHeaderText, normalizePurchaseItemText } from '@/domain/purchaseInvoiceText';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';
import { postPurchaseInvoicePayment, reversePurchaseInvoicePayments } from '@/data/walletsData';
import { addSupplierTransaction, getSuppliers } from '@/data/suppliersData';
import { allocateSupplierPayment, roundMoney } from '@/domain/supplierPaymentAllocation';
import { incrementProductQuantity } from '@/repositories/productRepository';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from '@/domain/money';

const KEY = STORAGE_KEYS.PURCHASE_INVOICES;

/**
 * مزامنة رصيد المورد مع فاتورة الشراء:
 * - الإضافة تسجل "purchase" بإجمالي الفاتورة ثم "payment" بالمدفوع مقدمًا.
 * - كل دفعة جديدة تسجل "payment" وتقلل الرصيد.
 * - حذف الفاتورة يسجل "return" بالمتبقي لإلغاء الدين غير المسدد.
 * أي خطأ في المورد لا يعطل حفظ الفاتورة نفسها.
 */
function syncSupplierBalance(
  supplierId: string | undefined,
  supplierName: string,
  type: 'purchase' | 'payment' | 'return',
  amount: number,
  createdBy: string,
  notes: string,
): void {
  if (!supplierId || !Number.isFinite(amount) || amount <= 0) return;
  try {
    addSupplierTransaction({
      supplierId,
      supplierName,
      type,
      amount,
      notes,
      createdBy,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Failed to sync supplier balance for purchase invoice', error);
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
  });
}

function normalizeInvoice(row: PurchaseInvoiceRow): PurchaseInvoice {
  const totalAmount = toNumber(row.totalAmount);
  const paidAmount = Math.min(totalAmount, toNumber(row.paidAmount));
  return normalizePurchaseHeaderText({
    id: String(row.id ?? crypto.randomUUID()),
    invoiceNumber: String(row.invoiceNumber ?? ''),
    supplierId: row.supplierId ? String(row.supplierId) : undefined,
    supplierName: String(row.supplierName ?? '').trim(),
    invoiceDate: String(row.invoiceDate ?? new Date().toISOString().slice(0, 10)),
    totalAmount,
    paidAmount,
    remaining: Math.max(0, toNumber(row.remaining) || (totalAmount - paidAmount)),
    paymentMethod: (row.paymentMethod ?? 'cash') as PaymentMethod,
    items: Array.isArray(row.items) ? row.items.map(normalizeItem) : [],
    status: (row.status ?? deriveStatus(totalAmount, paidAmount)) as InvoiceStatus,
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
    if (invoicesCache) return invoicesCache;
    return refreshElectronInvoices();
  }

  const invoices = loadLocalInvoices();
  setInvoicesState(invoices);
  return invoicesCache ?? [];
}

function saveInvoices(invoices: PurchaseInvoice[]): void {
  const normalized = sortInvoices(invoices.map(normalizeInvoice));
  setStorageItem(KEY, normalized);
  setInvoicesState(normalized);
  emitDataChange(KEY);
}

function getNextInvoiceNumber(invoices: PurchaseInvoice[]): string {
  return nextInvoiceNumber('purchase', invoices.map((invoice) => invoice.invoiceNumber));
}

function applyPurchaseStock(invoice: PurchaseInvoice, direction: 1 | -1): void {
  for (const item of invoice.items) {
    if (!item.productId || item.quantity <= 0) continue;
    try {
      incrementProductQuantity(item.productId, direction * item.quantity);
    } catch (error) {
      console.error('Failed to update stock for purchase invoice item', item.productId, error);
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
    void postPurchaseInvoicePayment(invoice, data.paidAmount).catch((error) =>
      console.error('Failed to post purchase invoice payment to wallet', error),
    );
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
  saveInvoices([...all, invoice]);
  syncSupplierBalance(invoice.supplierId, invoice.supplierName, 'purchase', invoice.totalAmount, invoice.createdBy, `فاتورة شراء ${invoice.invoiceNumber}`);
  syncSupplierBalance(invoice.supplierId, invoice.supplierName, 'payment', invoice.paidAmount, invoice.createdBy, `دفعة أولى فاتورة شراء ${invoice.invoiceNumber}`);
  void postPurchaseInvoicePayment(invoice, invoice.paidAmount).catch((error) =>
    console.error('Failed to post purchase invoice payment to wallet', error),
  );
  applyPurchaseStock(invoice, 1);
  return invoice;
}

export function updatePurchaseInvoice(id: string, data: Partial<PurchaseInvoice>): void {
  if (hasElectronIpc()) {
    callElectronSync('db-sync:purchase_invoices:update', id, data);
    refreshElectronInvoices();
    emitDataChange(KEY);
    return;
  }

  saveInvoices(getPurchaseInvoices().map((invoice) => {
    if (invoice.id !== id) return invoice;
    const updated = normalizeInvoice({ ...invoice, ...data, updatedAt: new Date().toISOString() });
    updated.remaining = updated.totalAmount - updated.paidAmount;
    updated.status = deriveStatus(updated.totalAmount, updated.paidAmount);
    return updated;
  }));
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
  if (hasElectronIpc()) {
    callElectronSync('db-sync:purchase_invoices:applyPayment', id, amount);
    refreshElectronInvoices();
    emitDataChange(KEY);
    const after = getPurchaseInvoices().find((item) => item.id === id);
    if (before && after) {
      syncSupplierBalance(after.supplierId, after.supplierName, 'payment', after.paidAmount - before.paidAmount, after.createdBy, `دفعة فاتورة شراء ${after.invoiceNumber}`);
      if (postToWallet) {
        void postPurchaseInvoicePayment(after, after.paidAmount - before.paidAmount).catch((error) =>
          console.error('Failed to post purchase invoice payment to wallet', error),
        );
      }
    }
    return after;
  }

  const invoice = getPurchaseInvoices().find((item) => item.id === id);
  if (!invoice) return undefined;
  updatePurchaseInvoice(id, { paidAmount: Math.min(invoice.paidAmount + amount, invoice.totalAmount) });
  const updated = getPurchaseInvoices().find((item) => item.id === id);
  if (updated) {
    syncSupplierBalance(updated.supplierId, updated.supplierName, 'payment', updated.paidAmount - invoice.paidAmount, updated.createdBy, `دفعة فاتورة شراء ${updated.invoiceNumber}`);
    if (postToWallet) {
      void postPurchaseInvoicePayment(updated, updated.paidAmount - invoice.paidAmount).catch((error) =>
        console.error('Failed to post purchase invoice payment to wallet', error),
      );
    }
  }
  return updated;
}

export function deletePurchaseInvoice(id: string): void {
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
