// ============================================================
// cashChange.ts — حدود الفكة في نقطة البيع
// ============================================================
// خانة «المبلغ المدفوع» كانت بتقبل 999,999,999,999 ج.م على فاتورة 180
// وتعرض فكة خيالية من غير أي تحذير. الفكة الكبيرة مؤشر إدخال غلط (صفر زيادة)،
// فبنحددها بسقف واضح بدل ما تتسجل في الفاتورة والدرج.
export const MAX_CASH_CHANGE = 100_000;

export function maxTenderedAmount(grandTotal: number): number {
  const total = Number.isFinite(grandTotal) && grandTotal > 0 ? grandTotal : 0;
  return Math.round((total + MAX_CASH_CHANGE) * 100) / 100;
}

/** رسالة عربية لو المبلغ أكبر من المسموح، أو null. */
export function tenderedAmountError(tendered: number, grandTotal: number): string | null {
  if (!Number.isFinite(tendered)) return 'أدخل مبلغًا صحيحًا';
  if (tendered > maxTenderedAmount(grandTotal)) {
    return `الفكة أكبر من ${MAX_CASH_CHANGE.toLocaleString('en-US')} ج.م — راجع المبلغ المدفوع`;
  }
  return null;
}
