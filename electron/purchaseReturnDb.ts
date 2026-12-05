import type Database from 'better-sqlite3';
import type { CreatePurchaseReturnInput, PurchaseReturn } from '../src/data/purchaseReturnsData';
import type { PurchaseInvoice } from '../src/data/purchaseInvoicesData';
import type { ProductBatch } from '../src/domain/types';
import { planPurchaseReturn, purchaseDue, purchaseStatus, assertPurchaseReturnRetry } from '../src/domain/purchaseReturnCommit';

type DB = Database.Database;
export function returnedPurchaseDebt(db: DB, invoiceId: string): number {
  return (db.prepare('SELECT COALESCE(SUM(supplierDebtReduction), 0) AS amount FROM purchase_returns WHERE purchaseInvoiceId = ?').get(invoiceId) as { amount: number }).amount;
}
export function commitPurchaseReturn(db: DB, input: CreatePurchaseReturnInput): PurchaseReturn {
  return db.transaction(() => {
    const id = input.requestId || crypto.randomUUID();
    const existing = db.prepare('SELECT * FROM purchase_returns WHERE id = ?').get(id) as PurchaseReturn | undefined;
    if (existing) {
      assertPurchaseReturnRetry(existing, input);
      return { ...existing, items: JSON.parse(existing.items as unknown as string) };
    }
    const invoice = db.prepare('SELECT * FROM purchase_invoices WHERE id = ?').get(input.purchaseInvoiceId) as PurchaseInvoice | undefined;
    if (!invoice) throw new Error('فاتورة الشراء غير موجودة');
    invoice.items = (db.prepare('SELECT * FROM purchase_invoice_items WHERE invoiceId = ?').all(invoice.id) as Array<PurchaseInvoice['items'][number] & { batchIds: string }>).map(row => ({ ...row, batchIds: row.batchIds ? JSON.parse(row.batchIds) : [] }));
    const returns = db.prepare('SELECT * FROM purchase_returns WHERE purchaseInvoiceId = ?').all(invoice.id) as PurchaseReturn[];
    const batchIds = [...new Set(invoice.items.flatMap(item => item.batchIds ?? []))];
    const batches = batchIds.map(batchId => db.prepare('SELECT * FROM product_batches WHERE id = ?').get(batchId)).filter(Boolean) as ProductBatch[];
    const locations = new Map<string, 'products' | 'accessories'>();
    const products = [...new Set(invoice.items.flatMap(item => item.productId ? [item.productId] : []))].flatMap(productId => {
      const candidates = (['products', 'accessories'] as const).flatMap(table => {
        const row = db.prepare(`SELECT id, quantity FROM ${table} WHERE id = ? AND COALESCE(isArchived, 0) = 0 AND deletedAt IS NULL`).get(productId) as { id: string; quantity: number } | undefined;
        return row ? [{ table, row }] : [];
      });
      if (candidates.length > 1) throw new Error('معرف المنتج غير فريد بين مصادر المخزون');
      if (!candidates.length) return [];
      locations.set(productId, candidates[0].table);
      return [candidates[0].row];
    });
    const suppliers = db.prepare('SELECT id, name, balance FROM suppliers WHERE (id = ? OR name = ?) AND COALESCE(isArchived, 0) = 0 AND deletedAt IS NULL').all(invoice.supplierId ?? null, invoice.supplierName) as Array<{ id: string; name: string; balance: number }>;
    const wallets = db.prepare('SELECT id, isDefault FROM wallets ORDER BY isDefault DESC, createdAt ASC, id ASC').all() as Array<{ id: string; isDefault: number }>;
    // Generate in the same writer transaction; never trust a renderer counter.
    const sequence = (db.prepare('SELECT COUNT(*) AS n FROM purchase_returns').get() as { n: number }).n + 1;
    let number = `PR-${String(sequence).padStart(6, '0')}`;
    let suffix = sequence;
    while (db.prepare('SELECT id FROM purchase_returns WHERE returnNumber = ?').get(number)) number = `PR-${String(++suffix).padStart(6, '0')}`;
    const plan = planPurchaseReturn({ invoice, returns, batches, products, suppliers, wallets }, input, id, number);
    const row = plan.record;
    // Every statement below is inside one SQLite transaction. A failing final
    // INSERT, constraint, disk write or trigger rolls all preceding legs back.
    for (const item of row.items) {
      for (const allocation of item.batchAllocations) {
        const updated = db.prepare('UPDATE product_batches SET remainingQty = remainingQty - ?, updatedAt = ? WHERE id = ? AND productId = ? AND remainingQty >= ?').run(allocation.quantity, row.createdAt, allocation.batchId, item.productId, allocation.quantity);
        if (updated.changes !== 1) throw new Error('تغيّرت كمية المخزون أثناء العملية');
      }
    }
    for (const [productId, product] of plan.products) {
      if (!row.items.some(item => item.productId === productId)) continue;
      const table = locations.get(productId)!;
      db.prepare(`UPDATE ${table} SET quantity = ?, updatedAt = ? WHERE id = ?`).run(product.quantity, row.createdAt, productId);
    }
    if (row.supplierDebtReduction > 0 && plan.supplier) {
      const before = plan.supplier.balance;
      const after = Math.round((before - row.supplierDebtReduction) * 100) / 100;
      db.prepare('UPDATE suppliers SET balance = ?, updatedAt = ? WHERE id = ?').run(after, row.createdAt, plan.supplier.id);
      db.prepare('INSERT INTO supplier_transactions (id, supplierId, supplierName, type, amount, balanceBefore, balanceAfter, notes, createdBy, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(`pr-ledger-${id}`, plan.supplier.id, plan.supplier.name, 'return', row.supplierDebtReduction, before, after, `مرتجع شراء ${invoice.invoiceNumber} — ${row.returnNumber}`, row.createdBy, row.createdAt);
    }
    if (row.cashRefund > 0 && plan.wallet) {
      db.prepare('INSERT INTO safe_transactions (id, walletId, type, subType, amount, description, relatedId, affectsCapital, affectsProfit, createdBy, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)').run(`pr-refund-${id}`, plan.wallet.id, 'deposit', 'purchase_return_refund', row.cashRefund, `رد نقدي لمرتجع شراء ${invoice.invoiceNumber}`, id, row.createdBy, row.createdAt);
    }
    db.prepare('UPDATE purchase_invoices SET remaining = ?, status = ?, updatedAt = ? WHERE id = ?').run(plan.remaining, plan.status, row.createdAt, invoice.id);
    db.prepare('INSERT INTO purchase_returns (id, returnNumber, purchaseInvoiceId, originalInvoiceNumber, supplierId, supplierName, items, totalAmount, supplierDebtReduction, cashRefund, createdBy, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, row.returnNumber, invoice.id, invoice.invoiceNumber, row.supplierId ?? null, row.supplierName, JSON.stringify(row.items), row.totalAmount, row.supplierDebtReduction, row.cashRefund, row.createdBy, row.createdAt);
    return row;
  }).immediate();
}
export function reconcilePurchaseReturnDues(db: DB): void {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('purchase_invoices', 'purchase_returns')").all() as Array<{ name: string }>;
  if (tables.length !== 2) return;
  db.prepare(`UPDATE purchase_invoices SET remaining = MAX(0, ROUND(totalAmount - paidAmount - COALESCE((SELECT SUM(supplierDebtReduction) FROM purchase_returns WHERE purchaseInvoiceId = purchase_invoices.id), 0), 2)) WHERE id IN (SELECT purchaseInvoiceId FROM purchase_returns)`).run();
  db.prepare(`UPDATE purchase_invoices SET status = CASE WHEN remaining <= 0.005 THEN 'paid' WHEN paidAmount > 0 THEN 'partial' ELSE 'confirmed' END WHERE id IN (SELECT purchaseInvoiceId FROM purchase_returns)`).run();
}
export { purchaseDue, purchaseStatus };
