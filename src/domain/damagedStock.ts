import type { DamagedItem, DamagedStockEffect, ProductBatch, StockMovement } from './types';
import { planFifoSale } from './calculations/fifo';
import { createStockMovement } from './stock';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from './money';
import { damagedTextError } from './damagedText';

export type DamagedStockDocument = Pick<DamagedItem, 'id' | 'productId' | 'quantity' | 'stockEffect'>;
export interface DamageStockProduct { id: string; name: string; quantity: number; warehouseId?: string; unit?: boolean }

export function stockDocument(row: Record<string, unknown>): DamagedStockDocument {
  return { id: String(row.id), productId: row.productId ? String(row.productId) : undefined,
    quantity: Number(row.quantity ?? 1), stockEffect: parseDamagedStockEffect(row.stockEffect) };
}

export function parseDamagedStockEffect(value: unknown): DamagedStockEffect | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  // Corrupt/unknown provenance must never become an apparently safe legacy record.
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  if (!parsed || typeof parsed !== 'object' || (parsed as DamagedStockEffect).version !== 1) {
    throw new Error('بيانات مصدر دفعات الهالك غير صالحة؛ يلزم مراجعة السجل');
  }
  return parsed as DamagedStockEffect;
}

export function damagedStockSignature(item: DamagedStockDocument | null): string {
  return JSON.stringify(item ? { id: item.id, productId: item.productId || undefined, quantity: item.quantity,
    stockEffect: parseDamagedStockEffect(item.stockEffect) } : null);
}

export function validateDamageWrite(item: Pick<DamagedItem, 'quantity' | 'costPrice' | 'productName' | 'reason'>): void {
  if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_ITEM_QUANTITY
    || !Number.isFinite(item.costPrice) || item.costPrice < 0 || item.costPrice > MAX_MONEY_AMOUNT
    || item.quantity * item.costPrice > MAX_MONEY_AMOUNT) throw new Error('كمية الهالك أو التكلفة غير صالحة');
  const textError = damagedTextError(item);
  if (textError) throw new Error(textError);
  if (!item.productName.trim()) throw new Error('اسم المنتج مطلوب');
}

/**
 * Policy: no historical backfill/reconciliation, and no inference from amount/name/date.
 * Linked legacy documents with no stockEffect permit metadata-only edits, but cannot be
 * deleted, resized or relinked automatically. Unlinked historical documents remain editable.
 * New stock with NO batch history is explicitly unbatched. Any batch history (including
 * exhausted lots) requires sufficient FIFO stock; a shortage is never filled synthetically.
 * Loss remains the entered document cost; lot costs are recorded separately as provenance.
 */
export function planDamagedStockChange(
  previous: DamagedStockDocument | null,
  next: DamagedItem | null,
  products: DamageStockProduct[],
  batches: ProductBatch[],
  userId = 'system',
) {
  if (next) validateDamageWrite(next);
  if (!previous && !next) throw new Error('سجل الهالك غير موجود');
  if (previous && next && previous.id !== next.id) throw new Error('معرّف سجل الهالك تغير');
  const sameLink = !!previous && !!next && previous.productId === next.productId;
  const unchanged = sameLink && previous!.quantity === next!.quantity;
  const originalEffect = parseDamagedStockEffect(previous?.stockEffect);
  if (previous?.productId && !originalEffect && !unchanged) {
    throw new Error('سجل هالك قديم بلا مرجع دفعات؛ لا يمكن تغيير كميته أو ربطه أو حذفه تلقائيًا. يلزم مراجعة المخزون يدويًا');
  }
  // Metadata edits do not rewrite allocations or demand that an old product still exists.
  if (unchanged) return { item: { ...next!, stockEffect: originalEffect }, batches, movements: [] as StockMovement[] };

  const byId = new Map(batches.map(b => [b.id, { ...b }]));
  if (byId.size !== batches.length) throw new Error('معرّفات دفعات مكررة؛ يلزم مراجعة المخزون');
  const movements: StockMovement[] = [];
  const working = new Map(products.map(p => [p.id, { ...p }]));
  if (working.size !== products.length) throw new Error('معرّفات منتجات مكررة؛ يلزم مراجعة المخزون');
  const product = (id: string) => {
    const p = working.get(id);
    if (!p) throw new Error(`المنتج "${id}" لم يعد موجودًا في المخزون؛ لم يتم حفظ أي تغيير`);
    if (!Number.isInteger(p.quantity) || p.quantity < 0) throw new Error('كمية المخزون غير صالحة');
    return p;
  };
  const changeStock = (id: string, delta: number) => {
    if (!delta) return;
    const p = product(id);
    const quantity = p.quantity + delta;
    if (quantity < 0 || quantity > MAX_ITEM_QUANTITY || (p.unit && quantity > 1)) {
      throw new Error(`الكمية غير متوفرة أو غير صالحة من "${p.name}". المتاح: ${p.quantity}`);
    }
    const m = createStockMovement(id, 'manual_adjustment', delta, p.quantity,
      `${!next ? 'حذف' : previous ? 'تعديل' : 'تسجيل'} سجل هالك: ${next?.reason || 'استرجاع الكمية الأصلية'}`,
      userId, (next ?? previous)!.id, p.warehouseId);
    p.quantity = m.newQuantity;
    movements.push(m);
  };

  let effect: DamagedStockEffect | undefined;
  if (originalEffect) {
    if (!previous?.productId || originalEffect.productId !== previous.productId || originalEffect.quantity !== previous.quantity
      || !Number.isInteger(originalEffect.unbatchedQuantity) || originalEffect.unbatchedQuantity < 0
      || !Array.isArray(originalEffect.allocations)) throw new Error('مرجع دفعات الهالك لا يطابق المستند');
    effect = { ...originalEffect, allocations: originalEffect.allocations.map(a => ({ ...a })) };
    const ids = new Set<string>();
    let total = effect.unbatchedQuantity;
    for (const a of effect.allocations) {
      const b = byId.get(a.batchId);
      if (ids.has(a.batchId) || !Number.isInteger(a.quantity) || a.quantity <= 0 || !b
        || b.productId !== effect.productId || b.costPrice !== a.costPrice
        || !Number.isInteger(b.quantity) || b.quantity < 0
        || !Number.isInteger(b.remainingQty) || b.remainingQty < 0 || b.remainingQty + a.quantity > b.quantity) {
        throw new Error(`تعذر التحقق من الدفعة الأصلية ${a.batchId}؛ يلزم مراجعة المخزون`);
      }
      ids.add(a.batchId);
      total += a.quantity;
    }
    if (total !== previous.quantity) throw new Error('كمية مرجع دفعات الهالك لا تطابق المستند');
    product(effect.productId);
  }

  const restore = (qty: number) => {
    if (!effect || !qty) return;
    let left = qty;
    // Reduce the last allocations first; retain the originally consumed FIFO head.
    for (let i = effect.allocations.length - 1; i >= 0 && left; i--) {
      const a = effect.allocations[i];
      const returned = Math.min(left, a.quantity);
      byId.get(a.batchId)!.remainingQty += returned;
      a.quantity -= returned;
      left -= returned;
    }
    effect.allocations = effect.allocations.filter(a => a.quantity > 0);
    if (left > effect.unbatchedQuantity) throw new Error('مصدر كمية الهالك غير مكتمل');
    effect.unbatchedQuantity -= left;
    effect.quantity -= qty;
    changeStock(effect.productId, qty);
  };

  if (effect && !sameLink) { restore(effect.quantity); effect = undefined; }
  if (next?.productId) {
    product(next.productId);
    effect ??= { version: 1, productId: next.productId, quantity: 0, allocations: [], unbatchedQuantity: 0 };
    const delta = next.quantity - effect.quantity;
    if (delta < 0) restore(-delta);
    if (delta > 0) {
      changeStock(next.productId, -delta);
      const history = [...byId.values()].filter(b => b.productId === next.productId);
      if (!history.length) effect.unbatchedQuantity += delta;
      else {
        if (history.some(b => !Number.isInteger(b.quantity) || b.quantity < 0
          || !Number.isInteger(b.remainingQty) || b.remainingQty < 0 || b.remainingQty > b.quantity
          || !Number.isFinite(b.costPrice) || b.costPrice < 0)) throw new Error('بيانات دفعات المخزون غير صالحة');
        const time = (value: string) => Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;
        const active = history.filter(b => b.remainingQty > 0).sort((a, b) =>
          time(a.purchaseDate) - time(b.purchaseDate) || time(a.createdAt) - time(b.createdAt) || a.id.localeCompare(b.id));
        const plan = planFifoSale(active, delta);
        for (const a of plan.batches) {
          byId.get(a.batchId)!.remainingQty -= a.qtyFromBatch;
          const existing = effect.allocations.find(entry => entry.batchId === a.batchId);
          if (existing) existing.quantity += a.qtyFromBatch;
          else effect.allocations.push({ batchId: a.batchId, quantity: a.qtyFromBatch, costPrice: a.costPrice });
        }
      }
      effect.quantity += delta;
    }
  }
  const now = new Date().toISOString();
  return { item: next ? { ...next, stockEffect: effect } : null,
    batches: batches.map(b => byId.get(b.id)!.remainingQty === b.remainingQty ? b : { ...byId.get(b.id)!, updatedAt: now }), movements };
}
