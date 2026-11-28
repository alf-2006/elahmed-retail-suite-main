// ============================================================
// Damaged items helpers: category mapping + month totals
// ============================================================
import type { DamagedItemCategory } from '@/domain/types';

/** يخمن تصنيف الهالك من نوع المنتج في المخزون (categoryId) ومن اسمه. */
export function damagedCategoryForProduct(categoryId: string | undefined, name: string): DamagedItemCategory {
  const id = String(categoryId ?? '');
  const lower = String(name ?? '').toLowerCase();
  if (/كابل|كيبل|cable|hdmi|usb|شاحن|charger/.test(lower) && /acc|spare|cable|other/.test(id || 'acc')) return 'cable';
  if (id === 'mobile' || id === 'mobiles') return 'mobile';
  if (id === 'computer' || id === 'computers') return 'computer';
  if (id === 'device' || id === 'devices') return 'device';
  if (/_acc$|accessor/.test(id)) return 'accessory';
  if (/_spare$|car|oils/.test(id)) return 'other';
  return 'other';
}

/** إجمالي خسائر الشهر الحالي فقط (يستبعد تواريخ فارغة أو في المستقبل). */
export function totalLossInMonth<T extends { date: string; totalLoss: number }>(items: T[], now: Date = new Date()): number {
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  return items.reduce((sum, item) => {
    const t = new Date(item.date).getTime();
    return Number.isFinite(t) && t >= start && t < end ? sum + (Number(item.totalLoss) || 0) : sum;
  }, 0);
}
