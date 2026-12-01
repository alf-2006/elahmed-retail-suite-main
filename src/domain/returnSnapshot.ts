// ============================================================
// ELAHMED RETAIL OS — Return snapshot guard
//
// المشكلة: شاشة المرتجعات بتحتفظ بفاتورة "لقطة" وقت البحث. لو تبويب تاني
// سجّل مرتجع أو ألغى الفاتورة أو عدّل الإجمالي قبل ما الكاشير يضغط "تنفيذ"،
// الشاشة كانت بتكمل على البيانات القديمة وتسترد فلوس تاني (استرداد مزدوج)
// أو تسترد فاتورة ملغاة أصلاً.
//
// الحل: بنحتفظ ببصمة (signature) للفاتورة ومرتجعاتها وقت البحث، ونقارنها
// وقت التنفيذ على البيانات الطازجة من التخزين. أي فرق = نوقف العملية ونطلب
// من المستخدم يعيد البحث.
// ============================================================

export interface SaleLike {
  id: string;
  voidedAt?: string | null;
  total?: number;
  discount?: number;
  items: ReadonlyArray<{ productId: string; qty: number }>;
}

export interface ReturnLike {
  id?: string;
  originalSaleId?: string;
  totalRefund?: number;
  items: ReadonlyArray<{ productId: string; qty: number }>;
}

export interface ReturnSnapshot {
  saleId: string;
  signature: string;
  /** إجمالي المبلغ المسترد قبل هذه العملية (بالقرش) */
  refundedCents: number;
}

function cents(value: number | undefined): number {
  return Math.max(0, Math.round((Number(value) || 0) * 100));
}

function returnsForSale(saleId: string, returns: readonly ReturnLike[]): ReturnLike[] {
  return returns.filter((record) => record.originalSaleId === saleId);
}

/**
 * بصمة ثابتة (sorted) للفاتورة + كل مرتجعاتها. أي تغيير في الإجمالي،
 * الإلغاء، كميات السطور، أو سجل مرتجع جديد بيغيّر البصمة.
 */
export function buildReturnSnapshot(
  sale: SaleLike,
  returns: readonly ReturnLike[]
): ReturnSnapshot {
  const saleReturns = returnsForSale(sale.id, returns);
  const sold = sale.items
    .map((item) => `${item.productId}:${item.qty}`)
    .slice()
    .sort()
    .join(',');
  const refunded = saleReturns
    .map((record) => `${record.id ?? '?'}:${cents(record.totalRefund)}:${record.items
      .map((item) => `${item.productId}x${item.qty}`)
      .slice()
      .sort()
      .join('+')}`)
    .sort()
    .join('|');
  const refundedCents = saleReturns.reduce((sum, record) => sum + cents(record.totalRefund), 0);
  const signature = [
    `sale:${sale.id}`,
    `voided:${sale.voidedAt ? '1' : '0'}`,
    `total:${cents(sale.total)}`,
    `discount:${cents(sale.discount)}`,
    `sold:${sold}`,
    `returns:${refunded}`,
  ].join(';');

  return { saleId: sale.id, signature, refundedCents };
}

export type ReturnSnapshotChange =
  | 'invoice_voided'
  | 'invoice_changed'
  | 'new_return_recorded';

export interface ReturnSnapshotDiff {
  changed: boolean;
  reasons: ReturnSnapshotChange[];
  refundedCents: number;
}

/**
 * مقارنة البصمة المحفوظة مع الحالة الحالية. بترجع أسباب التغيير عشان
 * الشاشة تعرض رسالة مفهومة للكاشير.
 */
export function diffReturnSnapshot(
  previous: ReturnSnapshot,
  sale: SaleLike,
  returns: readonly ReturnLike[]
): ReturnSnapshotDiff {
  const current = buildReturnSnapshot(sale, returns);
  const reasons: ReturnSnapshotChange[] = [];

  if (previous.signature !== current.signature) {
    const previousParts = previous.signature.split(';');
    const currentParts = current.signature.split(';');
    const previousVoided = previousParts.find((part) => part.startsWith('voided:')) === 'voided:1';
    const currentVoided = currentParts.find((part) => part.startsWith('voided:')) === 'voided:1';
    if (currentVoided && !previousVoided) reasons.push('invoice_voided');

    const previousReturns = previousParts.find((part) => part.startsWith('returns:')) ?? 'returns:';
    const currentReturns = currentParts.find((part) => part.startsWith('returns:')) ?? 'returns:';
    if (currentReturns !== previousReturns) reasons.push('new_return_recorded');

    const previousSale = previousParts.filter((part) => !part.startsWith('returns:')).join(';');
    const currentSale = currentParts.filter((part) => !part.startsWith('returns:')).join(';');
    if (currentSale !== previousSale && !(currentVoided && !previousVoided)) {
      reasons.push('invoice_changed');
    }

    if (reasons.length === 0) reasons.push('invoice_changed');
  }

  return {
    changed: reasons.length > 0,
    reasons,
    refundedCents: current.refundedCents,
  };
}

const REASON_MESSAGES: Record<ReturnSnapshotChange, string> = {
  invoice_voided: 'الفاتورة اتلغت في تبويب تاني — لا يمكن تسجيل مرتجع عليها',
  invoice_changed: 'بيانات الفاتورة اتغيرت في تبويب تاني — أعد البحث قبل التنفيذ',
  new_return_recorded: 'اتسجل مرتجع جديد لنفس الفاتورة في تبويب تاني — أعد البحث قبل التنفيذ',
};

export function describeReturnSnapshotChange(reasons: readonly ReturnSnapshotChange[]): string {
  const unique = Array.from(new Set(reasons));
  return unique.map((reason) => REASON_MESSAGES[reason]).join(' | ');
}

/** كمية المنتج المباعة إجمالًا في كل سطور الفاتورة */
export function soldQtyForProduct(sale: { items: ReadonlyArray<{ productId: string; qty: number }> }, productId: string): number {
  return sale.items
    .filter((item) => item.productId === productId)
    .reduce((sum, item) => sum + item.qty, 0);
}
