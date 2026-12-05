import type Database from 'better-sqlite3';
import type { SaleResult } from '../src/services/saleService';
import type { ProductSource } from '../src/domain/types';

type DB = InstanceType<typeof Database>;
export interface CheckoutPayload extends SaleResult {
  sources: Record<string, ProductSource>;
  allowOversell: boolean;
}

/** One SQLite transaction, including cash and durable draft disposal.
 * Existing sale upsert SQL is supplied by the IPC handler to avoid duplicating it.
 */
export function commitSaleCheckout(db: DB, payload: CheckoutPayload, persistSale: (sale: CheckoutPayload['sale']) => unknown) {
  return db.transaction(() => {
    const { sale } = payload;
    if (!sale?.id || !Array.isArray(sale.items) || !sale.items.length || !Number.isFinite(sale.total) || sale.total < 0) {
      throw new Error('بيانات بيع غير صحيحة');
    }
    // Same operation ID after an ambiguous IPC reply is never applied twice.
    const existing = db.prepare('SELECT id FROM sales WHERE id = ?').get(sale.id);
    if (existing) return { ok: true, saleId: sale.id, alreadyCommitted: true };
    const quantities = new Map<string, number>();
    const previousQuantities = new Map<string, number>();
    const batches = new Map<string, number>();
    for (const item of sale.items) {
      if (!Number.isInteger(item.qty) || item.qty <= 0) throw new Error('كمية بيع غير صحيحة');
      quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.qty);
      for (const batch of item.batches ?? []) {
        if (batch.batchId.startsWith('auto-')) continue;
        batches.set(batch.batchId, (batches.get(batch.batchId) ?? 0) + batch.qtyFromBatch);
      }
    }
    for (const [id, qty] of quantities) {
      const source = payload.sources[id];
      if (source === 'car') continue; // Existing CarItem contract is not quantity-tracked.
      const table = source?.endsWith('_acc') || source?.endsWith('_spare') || source === 'car_oils' ? 'accessories' : 'products';
      const row = db.prepare(`SELECT quantity FROM ${table} WHERE id = ? AND deletedAt IS NULL`).get(id) as { quantity: number } | undefined;
      if (!row || (!payload.allowOversell && row.quantity < qty)) throw new Error('المخزون تغير؛ راجع البيع');
      previousQuantities.set(id, row.quantity);
      db.prepare(`UPDATE ${table} SET quantity = quantity - ?, updatedAt = ? WHERE id = ?`).run(qty, new Date().toISOString(), id);
    }
    for (const [id, qty] of batches) {
      if (!Number.isInteger(qty) || qty <= 0) throw new Error('دفعة بيع غير صحيحة');
      const updated = db.prepare('UPDATE product_batches SET remainingQty = remainingQty - ?, updatedAt = ? WHERE id = ? AND remainingQty >= ?').run(qty, new Date().toISOString(), id, qty);
      if (updated.changes !== 1) throw new Error('دفعات FIFO تغيرت؛ راجع البيع');
    }
    if (!persistSale(sale)) throw new Error('تعذر حفظ فاتورة البيع');
    const movement = db.prepare('INSERT INTO stock_movements (id, productId, type, quantityChange, previousQuantity, newQuantity, reason, referenceId, userId, timestamp, warehouseId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const m of payload.stockMovements) {
      const previousQuantity = previousQuantities.get(m.productId) ?? m.previousQuantity;
      const newQuantity = previousQuantity + m.quantityChange;
      previousQuantities.set(m.productId, newQuantity);
      movement.run(m.id, m.productId, m.type, m.quantityChange, previousQuantity, newQuantity, m.reason ?? null, m.referenceId ?? null, m.userId ?? null, m.timestamp, m.warehouseId ?? null);
    }
    const audit = db.prepare('INSERT INTO audit_logs (id, userId, action, entityType, entityId, beforeStateJson, afterStateJson, machineId, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const a of payload.auditEntries) {
      audit.run(a.id, a.userId, a.action, a.entityType, a.entityId, a.beforeState ? JSON.stringify(a.beforeState) : null, a.afterState ? JSON.stringify(a.afterState) : null, a.machineId ?? null, a.timestamp);
    }
    const cash = sale.paymentMethod === 'card' ? 0 : sale.paymentMethod === 'split' ? Math.min(sale.total, Math.max(0, Number(sale.cashAmount) || 0)) : sale.total;
    if (cash > 0) {
      let wallet = db.prepare('SELECT id FROM wallets ORDER BY isDefault DESC, createdAt ASC LIMIT 1').get() as { id: string } | undefined;
      if (!wallet) {
        db.prepare("INSERT INTO wallets (id, name, type, balance, isDefault, createdAt, updatedAt) VALUES ('wallet_cash', 'الصندوق', 'cash', 0, 1, ?, ?)").run(sale.date, sale.date);
        wallet = { id: 'wallet_cash' };
      }
      db.prepare('INSERT INTO safe_transactions (id, walletId, type, subType, amount, description, relatedId, affectsCapital, affectsProfit, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)').run(`sale-payment:${sale.id}`, wallet.id, 'deposit', `sale_${sale.paymentMethod}`, cash, `Sale ${sale.invoiceNumber}`, sale.id, sale.date);
    }
    const setting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
    setting.run('gx_current_cart', '[]');
    setting.run('gx_invoice_discount', '0');
    return { ok: true, saleId: sale.id, alreadyCommitted: false };
  })();
}
