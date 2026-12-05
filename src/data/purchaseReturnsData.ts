import { STORAGE_KEYS } from '@/config';
import { formatInvoiceNumber, maxInvoiceSequence } from '@/lib/invoiceNumbering';
import { getStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc } from '@/lib/electronDataBridge';
import { getBatches, invalidateBatchesCache } from '@/data/batchesData';
import type { ProductBatch } from '@/domain/types';
import { type PurchaseInvoice, type PurchaseInvoiceItem } from '@/data/purchaseInvoicesData';
import { planPurchaseReturn, assertPurchaseReturnRetry } from '@/domain/purchaseReturnCommit';
import { commitPurchaseReturnStorage, purchaseReturnStorageRaw, withPurchaseReturnLock } from '@/lib/purchaseReturnStorage';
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
  const rows = hasElectronIpc()
    ? callElectronSync<PurchaseReturnRow[]>('db-sync:purchase_returns:get')
    : loadLocalReturns();
  if (!Array.isArray(rows)) throw new Error('تعذر قراءة سجلات مرتجع الشراء');
  setReturnsState(rows);
  return purchaseInvoiceId ? returnsCache!.filter(row => row.purchaseInvoiceId === purchaseInvoiceId) : returnsCache!;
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
  const returned = getPurchaseReturns().flatMap(row => row.items).filter(line => line.purchaseItemId === item.id && line.productId === item.productId && line.batchAllocations.some(allocation => item.batchIds!.includes(allocation.batchId))).reduce((sum, line) => sum + line.quantity, 0);
  return Math.min(Math.max(0, item.quantity - returned), available);
}

export interface CreatePurchaseReturnInput {
  /** Stable persisted identity of this confirmation; retry with the same token. */
  requestId?: string;
  purchaseInvoiceId: string;
  items: Array<{ purchaseItemId: string; quantity: number }>;
  createdBy: string;
}

const pendingInvoices = new Set<string>();
const INVENTORY_KEYS = [...new Set([
  STORAGE_KEYS.PRODUCTS, STORAGE_KEYS.MOBILES, STORAGE_KEYS.COMPUTERS, STORAGE_KEYS.DEVICES,
  STORAGE_KEYS.MOBILE_ACCESSORIES, STORAGE_KEYS.COMPUTER_ACCESSORIES, STORAGE_KEYS.DEVICE_ACCESSORIES,
  STORAGE_KEYS.MOBILE_SPARE_PARTS, STORAGE_KEYS.COMPUTER_SPARE_PARTS, STORAGE_KEYS.DEVICE_SPARE_PARTS,
  STORAGE_KEYS.CAR_OILS, STORAGE_KEYS.CAR_SPARE_PARTS,
])];
function readArray<T>(key: string): T[] {
  const raw = purchaseReturnStorageRaw(key);
  const rows = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error(`بيانات غير صالحة (${key})`);
  return rows;
}
function refreshAfterCommit(): void {
  returnsCache = null;
  invalidateBatchesCache();
  // Data modules with private caches already listen for storage invalidation.
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
  for (const key of [KEY, STORAGE_KEYS.PURCHASE_INVOICES, STORAGE_KEYS.BATCHES, STORAGE_KEYS.SUPPLIERS, STORAGE_KEYS.SUPPLIER_TRANSACTIONS, STORAGE_KEYS.WALLET_TRANSACTIONS, ...INVENTORY_KEYS]) emitDataChange(key);
}
function commitLocalReturn(input: CreatePurchaseReturnInput): PurchaseReturn {
  const rows = readArray<PurchaseReturn>(KEY);
  const existing = input.requestId ? rows.find(row => row.id === input.requestId) : undefined;
  if (existing) {
    assertPurchaseReturnRetry(existing, input);
    return existing;
  }
  const invoices = readArray<PurchaseInvoice>(STORAGE_KEYS.PURCHASE_INVOICES);
  const invoice = invoices.find(row => row.id === input.purchaseInvoiceId);
  if (!invoice) throw new Error('فاتورة الشراء غير موجودة');
  const batches = readArray<ProductBatch>(STORAGE_KEYS.BATCHES);
  type ProductRow = { id: string; quantity: number; isArchived?: boolean; deletedAt?: string; updatedAt?: string };
  const inventory = new Map(INVENTORY_KEYS.map(key => [key, readArray<ProductRow>(key)]));
  const products = [...inventory.values()].flat().filter(row => !row.isArchived && !row.deletedAt);
  for (const item of invoice.items) if (item.productId && products.filter(row => row.id === item.productId).length > 1) throw new Error('معرف المنتج غير فريد بين مصادر المخزون');
  const suppliers = readArray<{ id: string; name: string; balance: number; updatedAt?: string }>(STORAGE_KEYS.SUPPLIERS);
  const wallets = readArray<{ id: string; isDefault?: boolean }>(STORAGE_KEYS.WALLETS);
  const plan = planPurchaseReturn({ invoice, returns: rows, batches, products, suppliers, wallets }, input, input.requestId || crypto.randomUUID(), formatInvoiceNumber('return_', maxInvoiceSequence('return_', rows.map(row => row.returnNumber)) + 1));
  const row = plan.record;
  const entries: Array<[string, unknown]> = [
    [STORAGE_KEYS.PURCHASE_INVOICES, invoices.map(entry => entry.id === invoice.id ? { ...entry, remaining: plan.remaining, status: plan.status, updatedAt: row.createdAt } : entry)],
    [STORAGE_KEYS.BATCHES, batches.map(batch => ({ ...batch, remainingQty: plan.batches.get(batch.id)!.remainingQty }))],
  ];
  for (const [key, products] of inventory) if (products.some(product => row.items.some(item => item.productId === product.id))) entries.push([key, products.map(product => row.items.some(item => item.productId === product.id) ? { ...product, quantity: plan.products.get(product.id)!.quantity, updatedAt: row.createdAt } : product)]);
  if (row.supplierDebtReduction > 0 && plan.supplier) {
    const balanceBefore = plan.supplier.balance;
    const balanceAfter = roundMoney(balanceBefore - row.supplierDebtReduction);
    entries.push([STORAGE_KEYS.SUPPLIERS, suppliers.map(supplier => supplier.id === plan.supplier!.id ? { ...supplier, balance: balanceAfter, updatedAt: row.createdAt } : supplier)]);
    entries.push([STORAGE_KEYS.SUPPLIER_TRANSACTIONS, [...readArray(STORAGE_KEYS.SUPPLIER_TRANSACTIONS), { id: `pr-ledger-${row.id}`, supplierId: plan.supplier.id, supplierName: plan.supplier.name, type: 'return', amount: row.supplierDebtReduction, balanceBefore, balanceAfter, notes: `مرتجع شراء ${invoice.invoiceNumber} — ${row.returnNumber}`, createdBy: row.createdBy, createdAt: row.createdAt }]]);
  }
  if (row.cashRefund > 0 && plan.wallet) entries.push([STORAGE_KEYS.WALLET_TRANSACTIONS, [...readArray(STORAGE_KEYS.WALLET_TRANSACTIONS), { id: `pr-refund-${row.id}`, walletId: plan.wallet.id, type: 'deposit', subType: 'purchase_return_refund', amount: row.cashRefund, reason: `رد نقدي لمرتجع شراء ${invoice.invoiceNumber}`, reference: row.id, date: row.createdAt }]]);
  entries.push([KEY, [...rows, row]]);
  commitPurchaseReturnStorage(entries);
  return row;
}
export async function createPurchaseReturn(input: CreatePurchaseReturnInput): Promise<PurchaseReturn> {
  input = { ...input, items: input.items.map(item => ({ ...item })) };
  if (pendingInvoices.has(input.purchaseInvoiceId)) throw new Error('جارٍ حفظ مرتجع هذه الفاتورة — لا تكرر التأكيد');
  pendingInvoices.add(input.purchaseInvoiceId);
  try {
    let record: PurchaseReturn;
    if (hasElectronIpc()) {
      const result = callElectronSync<{ success: boolean; record?: PurchaseReturn; error?: string }>('db-sync:purchase_returns:commit', input);
      if (!result?.success || !result.record) throw new Error(result?.error || 'تعذر حفظ مرتجع الشراء في قاعدة البيانات');
      record = normalizeReturn(result.record);
    } else record = await withPurchaseReturnLock(() => commitLocalReturn(input));
    refreshAfterCommit();
    return record;
  } finally { pendingInvoices.delete(input.purchaseInvoiceId); }
}
export function invalidatePurchaseReturnsCache(): void { returnsCache = null; }
