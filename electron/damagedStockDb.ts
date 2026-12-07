import type Database from 'better-sqlite3';
import type { DamagedItem, ProductBatch } from '../src/domain/types';
import { damagedStockSignature, parseDamagedStockEffect, planDamagedStockChange, stockDocument } from '../src/domain/damagedStock';
import type { DamageStockProduct, DamagedStockDocument } from '../src/domain/damagedStock';

type Row = Record<string, unknown>;
export interface DamagedStockCommand { expected: DamagedStockDocument | null; next: DamagedItem | null; userId?: string; requestId?: string }

/** One main-process transaction covers document, quantity, exact lots and movements. */
export function commitDamagedStockChange(db: Database.Database, command: DamagedStockCommand): DamagedItem | null {
  return db.transaction(() => {
    if (!command || (!command.expected && !command.next)) throw new Error('طلب هالك غير صالح');
    const { expected, next } = command;
    const id = (next ?? expected)!.id;
    if (!id || (expected && next && expected.id !== next.id)) throw new Error('معرّف سجل الهالك غير صالح');
    const row = db.prepare('SELECT * FROM damaged_items WHERE id = ?').get(id) as Row | undefined;
    const previous = row ? stockDocument(row) : null;
    if (damagedStockSignature(previous) !== damagedStockSignature(expected)) {
      throw new Error('سجل الهالك تغير؛ أعد تحميل الصفحة قبل المحاولة');
    }
    const sameStock = previous && next && previous.productId === next.productId && previous.quantity === next.quantity;
    const ids = [...new Set([previous?.productId, next?.productId].filter((id): id is string => !!id))];
    const products: DamageStockProduct[] = [];
    const locations = new Map<string, string>();
    let batches: ProductBatch[] = [];
    if (ids.length && !sameStock) {
      const placeholders = ids.map(() => '?').join(', ');
      for (const table of ['products', 'accessories', 'cars_inventory']) {
        const rows = db.prepare(`SELECT * FROM ${table} WHERE id IN (${placeholders})`).all(...ids) as Row[];
        for (const p of rows) {
          if (p.deletedAt) continue;
          const unit = table === 'cars_inventory';
          if (p.isArchived && !(unit && previous?.stockEffect?.productId === p.id)) continue;
          if (locations.has(String(p.id))) throw new Error('معرّف المنتج موجود في أكثر من مخزن؛ يلزم المراجعة');
          locations.set(String(p.id), table);
          products.push({ id: String(p.id), name: String(p.name ?? p.id),
            quantity: unit ? (p.isArchived ? 0 : 1) : Number(p.quantity ?? 0),
            warehouseId: p.warehouseId ? String(p.warehouseId) : undefined, unit });
        }
      }
      batches = db.prepare(`SELECT * FROM product_batches WHERE productId IN (${placeholders})`).all(...ids) as ProductBatch[];
    }
    const plan = planDamagedStockChange(previous, next, products, batches, command.userId);
    for (const m of plan.movements) {
      const table = locations.get(m.productId)!;
      const result = table === 'cars_inventory'
        ? db.prepare('UPDATE cars_inventory SET isArchived = ?, updatedAt = ? WHERE id = ?').run(m.newQuantity === 0 ? 1 : 0, m.timestamp, m.productId)
        : db.prepare(`UPDATE ${table} SET quantity = ?, updatedAt = ? WHERE id = ?`).run(m.newQuantity, m.timestamp, m.productId);
      if (result.changes !== 1) throw new Error('تعذر تحديث كمية المنتج');
    }
    for (let i = 0; i < batches.length; i++) {
      if (plan.batches[i] === batches[i]) continue;
      const b = plan.batches[i];
      const result = db.prepare('UPDATE product_batches SET remainingQty = ?, updatedAt = ? WHERE id = ? AND productId = ? AND remainingQty = ?')
        .run(b.remainingQty, b.updatedAt, b.id, b.productId, batches[i].remainingQty);
      if (result.changes !== 1) throw new Error('دفعات المخزون تغيرت؛ لم يتم الحفظ');
    }
    for (const m of plan.movements) {
      db.prepare(`INSERT INTO stock_movements (id, productId, type, quantityChange, previousQuantity,
        newQuantity, reason, referenceId, userId, timestamp, warehouseId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(m.id, m.productId, m.type, m.quantityChange, m.previousQuantity, m.newQuantity, m.reason,
          m.referenceId, m.userId, m.timestamp, m.warehouseId ?? null);
    }
    const item = plan.item;
    if (!item) {
      if (db.prepare('DELETE FROM damaged_items WHERE id = ?').run(id).changes !== 1) throw new Error('تعذر حذف سجل الهالك');
      return null;
    }
    const loss = row && item.quantity === Number(row.quantity) && item.costPrice === Number(row.costPrice)
      ? Number(row.estimatedLoss ?? 0) : item.quantity * item.costPrice;
    const values = [item.productName, item.productId ?? null, item.category, item.quantity, item.costPrice,
      item.reason, loss, item.addedBy, item.date,
      item.stockEffect ? JSON.stringify(item.stockEffect) : null];
    if (previous) {
      db.prepare(`UPDATE damaged_items SET productName = ?, productId = ?, inventoryType = ?, quantity = ?, costPrice = ?,
        reason = ?, estimatedLoss = ?, reportedBy = ?, date = ?, stockEffect = ? WHERE id = ?`).run(...values, id);
    } else {
      db.prepare(`INSERT INTO damaged_items (productName, productId, inventoryType, quantity, costPrice, reason,
        estimatedLoss, reportedBy, date, stockEffect, id, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(...values, id, item.createdAt);
    }
    const saved = db.prepare('SELECT * FROM damaged_items WHERE id = ?').get(id) as Row;
    return { id: String(saved.id), productName: String(saved.productName), productId: saved.productId ? String(saved.productId) : undefined,
      category: saved.inventoryType as DamagedItem['category'], quantity: Number(saved.quantity), costPrice: Number(saved.costPrice),
      totalLoss: Number(saved.estimatedLoss), reason: String(saved.reason ?? ''), addedBy: String(saved.reportedBy ?? ''),
      date: String(saved.date), createdAt: String(saved.createdAt), stockEffect: parseDamagedStockEffect(saved.stockEffect) };
  }).immediate();
}
