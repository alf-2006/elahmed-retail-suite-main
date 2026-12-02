import type { PurchaseInvoice, PurchaseInvoiceItem, InvoiceStatus } from '../data/purchaseInvoicesData';
import type { PurchaseReturn, PurchaseReturnItem, CreatePurchaseReturnInput } from '../data/purchaseReturnsData';
import type { ProductBatch } from './types';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from './money';
import { roundMoney } from './supplierPaymentAllocation';

export function purchaseDue(total: number, paid: number, debtReturned: number): number {
  return Math.max(0, roundMoney(total - paid - debtReturned));
}
export function purchaseStatus(remaining: number, paid: number): InvoiceStatus {
  return remaining <= 0.005 ? 'paid' : paid > 0 ? 'partial' : 'confirmed';
}
export interface ReturnSnapshot {
  invoice: PurchaseInvoice;
  returns: PurchaseReturn[];
  batches: ProductBatch[];
  products: Array<{ id: string; quantity: number }>;
  suppliers: Array<{ id: string; name: string; balance: number }>;
  wallets: Array<{ id: string; isDefault?: boolean | number }>;
}
export function parseReturnItems(items: unknown): PurchaseReturnItem[] {
  return (typeof items === 'string' ? JSON.parse(items) : items) as PurchaseReturnItem[];
}
export function planPurchaseReturn(snapshot: ReturnSnapshot, input: CreatePurchaseReturnInput, id: string, returnNumber: string) {
  const { invoice } = snapshot;
  if (!invoice) throw new Error('فاتورة الشراء غير موجودة');
  if (!Array.isArray(input.items) || !input.items.length) throw new Error('حدد كمية مرتجعة لبند واحد على الأقل');
  const previous = snapshot.returns.filter(row => row.purchaseInvoiceId === invoice.id);
  const seen = new Set<string>();
  const batches = new Map(snapshot.batches.map(row => [row.id, { ...row }]));
  const products = new Map(snapshot.products.map(row => [row.id, { ...row }]));
  const items: PurchaseReturnItem[] = [];
  for (const request of input.items) {
    if (seen.has(request.purchaseItemId)) throw new Error('بند مرتجع مكرر');
    seen.add(request.purchaseItemId);
    const quantity = Number(request.quantity);
    if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity < 0 || quantity > MAX_ITEM_QUANTITY) throw new Error('كمية الإرجاع غير صالحة');
    if (!quantity) continue;
    const item: PurchaseInvoiceItem | undefined = invoice.items.find(row => row.id === request.purchaseItemId);
    if (!item?.productId || !item.batchIds?.length) throw new Error('يلزم ربطه بفاتورة الشراء الأصلية');
    const already = previous.reduce((sum, row) => sum + parseReturnItems(row.items).filter(line => line.purchaseItemId === item.id).reduce((n, line) => n + line.quantity, 0), 0);
    const originalBatches = [...new Set(item.batchIds)].map(batchId => batches.get(batchId)).filter((row): row is ProductBatch => !!row && row.productId === item.productId).sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate));
    const available = Math.min(item.quantity - already, originalBatches.reduce((sum, row) => sum + row.remainingQty, 0));
    if (quantity > available) throw new Error(`الكمية المتاحة للإرجاع في بند «${item.productName}» هي ${Math.max(0, available)} فقط`);
    const product = products.get(item.productId);
    if (!product || product.quantity < quantity) throw new Error('كمية المنتج المحفوظة لا تكفي للمرتجع');
    product.quantity -= quantity;
    let pending = quantity;
    const batchAllocations = [];
    for (const batch of originalBatches) {
      const take = Math.min(pending, batch.remainingQty);
      if (take > 0) { batch.remainingQty -= take; pending -= take; batchAllocations.push({ batchId: batch.id, quantity: take }); }
    }
    items.push({ purchaseItemId: item.id, productId: item.productId, productName: item.productName, quantity, unitPrice: item.unitPrice, totalPrice: roundMoney(quantity * item.unitPrice), batchAllocations });
  }
  if (!items.length) throw new Error('حدد كمية مرتجعة لبند واحد على الأقل');
  const totalAmount = roundMoney(items.reduce((sum, item) => sum + item.totalPrice, 0));
  if (!Number.isFinite(totalAmount) || totalAmount <= 0 || totalAmount > MAX_MONEY_AMOUNT) throw new Error('إجمالي المرتجع غير صالح');
  const debtReturned = previous.reduce((sum, row) => sum + Number(row.supplierDebtReduction), 0);
  const owed = purchaseDue(invoice.totalAmount, invoice.paidAmount, debtReturned);
  const supplierDebtReduction = Math.min(totalAmount, owed);
  const cashRefund = roundMoney(totalAmount - supplierDebtReduction);
  const supplier = snapshot.suppliers.find(row => row.id === invoice.supplierId) ?? snapshot.suppliers.find(row => row.name.trim() === invoice.supplierName.trim());
  if (supplierDebtReduction > 0 && (!supplier || supplier.balance + 0.005 < supplierDebtReduction)) throw new Error('رصيد المورد الحالي لا يكفي لتخفيض هذا المرتجع — سجّل المورد وحدّث الفاتورة');
  if (cashRefund > 0 && invoice.paymentMethod !== 'cash') throw new Error('الجزء المدفوع من هذه الفاتورة ليس نقديًا؛ يلزم تسوية خارجية');
  const wallet = snapshot.wallets.find(row => row.isDefault) ?? snapshot.wallets[0];
  if (cashRefund > 0 && !wallet) throw new Error('تعذر تسجيل رد المبلغ في الخزنة — لم يتم تنفيذ المرتجع');
  const createdAt = new Date().toISOString();
  const record: PurchaseReturn = { id, returnNumber, purchaseInvoiceId: invoice.id, originalInvoiceNumber: invoice.invoiceNumber, supplierId: supplier?.id ?? invoice.supplierId, supplierName: invoice.supplierName, items, totalAmount, supplierDebtReduction, cashRefund, createdBy: input.createdBy, createdAt };
  const remaining = purchaseDue(invoice.totalAmount, invoice.paidAmount, debtReturned + supplierDebtReduction);
  return { record, supplier, wallet, batches, products, remaining, status: purchaseStatus(remaining, invoice.paidAmount) };
}

/** A token identifies one exact confirmation, not an arbitrary future return. */
export function assertPurchaseReturnRetry(record: PurchaseReturn, input: CreatePurchaseReturnInput): void {
  const expected = parseReturnItems(record.items).map(item => [item.purchaseItemId, item.quantity]).sort();
  const requested = input.items.filter(item => item.quantity > 0).map(item => [item.purchaseItemId, item.quantity]).sort();
  if (record.purchaseInvoiceId !== input.purchaseInvoiceId || JSON.stringify(expected) !== JSON.stringify(requested)) throw new Error('معرف عملية مستخدم لمرتجع مختلف');
}
