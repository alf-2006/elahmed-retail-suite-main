import { STORAGE_KEYS as K } from '@/config';
import type { DamagedItem, ProductBatch, StockMovement } from '@/domain/types';
import { damagedStockSignature, planDamagedStockChange, stockDocument } from '@/domain/damagedStock';
import type { DamageStockProduct } from '@/domain/damagedStock';
import { emitDataChange, hasElectronIpc } from '@/lib/electronDataBridge';
import { invalidateBatchesCache } from './batchesData';
import { invalidateCarsCache } from './carsData';
import { invalidateMovementsCache } from '@/repositories/stockRepository';

const INVENTORY_KEYS = [K.PRODUCTS, K.MOBILES, K.MOBILE_ACCESSORIES, K.MOBILE_SPARE_PARTS,
  K.COMPUTERS, K.COMPUTER_ACCESSORIES, K.COMPUTER_SPARE_PARTS, K.DEVICES,
  K.DEVICE_ACCESSORIES, K.DEVICE_SPARE_PARTS, K.CAR_SPARE_PARTS, K.CAR_OILS, K.CARS];
type Row = Record<string, unknown>;

/**
 * Browser: synchronous checked writes with compensation, NOT a crash-safe transaction.
 * The UI joins the POS Web Lock; stocktake/import/other nonparticipants can still race.
 * Reads are strict (no corrupt-store fallback), and all validation precedes all writes.
 * A caught write failure restores only our own writes; a rollback failure is explicit.
 */
export function persistDamagedStockChange(previous: DamagedItem | null, next: DamagedItem | null, userId: string): DamagedItem | null {
  if (hasElectronIpc()) {
    // Unlike callElectronSync, do not turn transport exceptions into optimistic success.
    const result = window.electron!.ipcRenderer.sendSync('db-sync:damaged_items:commitStockChange',
      { expected: previous ? stockDocument(previous as unknown as Row) : null, next, userId }) as
      { ok: boolean; item?: DamagedItem | null; error?: string } | null;
    if (!result?.ok || (next && (!result.item || result.item.id !== next.id))) {
      throw new Error(result?.error || 'تعذر تأكيد حفظ الهالك في قاعدة البيانات؛ راجع السجل قبل إعادة المحاولة');
    }
    invalidateBatchesCache();
    invalidateCarsCache();
    invalidateMovementsCache();
    for (const key of [K.DAMAGED_ITEMS, K.BATCHES, K.STOCK_MOVEMENTS, ...INVENTORY_KEYS]) emitDataChange(key);
    return result.item ?? null;
  }

  const originals = new Map<string, string | null>();
  const readArray = <T,>(key: string): T[] => {
    const raw = localStorage.getItem(key);
    originals.set(key, raw);
    const rows: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(rows)) throw new Error(`بيانات التخزين غير صالحة (${key})؛ لم يتم الحفظ`);
    return rows as T[];
  };
  const documents = readArray<Row>(K.DAMAGED_ITEMS);
  const id = (next ?? previous)!.id;
  const matches = documents.filter(row => row.id === id);
  if (matches.length > 1 || (previous ? matches.length !== 1 : matches.length !== 0)
    || (previous && damagedStockSignature(stockDocument(matches[0])) !== damagedStockSignature(previous))) {
    throw new Error('سجل الهالك تغير؛ أعد تحميل الصفحة قبل المحاولة');
  }
  const linked = !!previous?.productId || !!next?.productId;
  const sameStock = !!previous && !!next && previous.productId === next.productId && previous.quantity === next.quantity;
  const locations = new Map<string, { key: string; row: Row }>();
  const stores = new Map<string, Row[]>();
  const products: DamageStockProduct[] = [];
  const ids = new Set([previous?.productId, next?.productId].filter(Boolean));
  if (linked && !sameStock) {
    for (const key of INVENTORY_KEYS) {
      const rows = readArray<Row>(key);
      stores.set(key, rows);
      for (const row of rows) {
        if (!ids.has(String(row.id)) || row.deletedAt) continue;
        const unit = key === K.CARS;
        // Archived cars consumed by this very document must remain restorable.
        if (row.isArchived && !(unit && previous?.stockEffect?.productId === row.id)) continue;
        if (locations.has(String(row.id))) throw new Error('معرّف المنتج موجود في أكثر من مخزن؛ يلزم المراجعة');
        locations.set(String(row.id), { key, row });
        products.push({ id: String(row.id), name: String(row.name ?? row.id),
          quantity: unit ? (row.isArchived ? 0 : 1) : Number(row.quantity ?? 0),
          warehouseId: row.warehouseId ? String(row.warehouseId) : undefined, unit });
      }
    }
  }
  const batches = linked && !sameStock ? readArray<ProductBatch>(K.BATCHES) : [];
  const plan = planDamagedStockChange(previous, next, products, batches, userId);
  const writes = new Map<string, string>();
  const changedStores = new Set<string>();
  for (const movement of plan.movements) {
    const location = locations.get(movement.productId)!;
    location.row = { ...location.row, ...(location.key === K.CARS ? { isArchived: movement.newQuantity === 0 } : { quantity: movement.newQuantity }), updatedAt: movement.timestamp };
    stores.set(location.key, stores.get(location.key)!.map(row => row.id === movement.productId ? location.row : row));
    changedStores.add(location.key);
  }
  for (const key of changedStores) writes.set(key, JSON.stringify(stores.get(key)));
  if (plan.batches !== batches && plan.batches.some((b, i) => b !== batches[i])) writes.set(K.BATCHES, JSON.stringify(plan.batches));
  if (plan.movements.length) writes.set(K.STOCK_MOVEMENTS, JSON.stringify([...readArray<StockMovement>(K.STOCK_MOVEMENTS), ...plan.movements]));
  // Keep every other historical document byte-for-field intact; do not normalize the archive.
  const saved = plan.item;
  writes.set(K.DAMAGED_ITEMS, JSON.stringify(previous
    ? documents.flatMap(row => row.id !== id ? [row] : saved ? [{ ...row, ...saved, stockEffect: saved.stockEffect }] : [])
    : [...documents, saved]));

  const written: string[] = [];
  try {
    for (const [key, value] of writes) {
      if (localStorage.getItem(key) !== originals.get(key)) throw new Error(`التخزين تغير أثناء الحفظ (${key})`);
      localStorage.setItem(key, value);
      written.push(key);
      if (localStorage.getItem(key) !== value) throw new Error(`تعذر تأكيد الحفظ (${key})`);
    }
  } catch (error) {
    const failures: string[] = [];
    for (const key of written.reverse()) {
      try {
        if (localStorage.getItem(key) !== writes.get(key)) throw new Error('concurrent change');
        const original = originals.get(key)!;
        if (original === null) localStorage.removeItem(key); else localStorage.setItem(key, original);
        if (localStorage.getItem(key) !== original) throw new Error('unconfirmed rollback');
      } catch { failures.push(key); }
    }
    invalidateBatchesCache();
    if (failures.length) throw new Error(`فشل حفظ الهالك وتعذر التراجع الكامل (${failures.join(', ')}). توقف عن إعادة المحاولة وراجع المخزون والسجل؛ قد توجد تغييرات جزئية`);
    throw new Error(`تعذر حفظ الهالك؛ تمت إعادة التغييرات. ${error instanceof Error ? error.message : String(error)}`);
  }
  invalidateBatchesCache();
  invalidateCarsCache();
  invalidateMovementsCache();
  for (const key of writes.keys()) emitDataChange(key);
  return saved;
}
