/** حد طول سبب الإرجاع لكل منتج وللمرتجع ككل. */
export const RETURN_REASON_MAX = 200;
export const RETURN_REASON_TOTAL_MAX = 2000;

export interface ReturnReasonItem {
  name?: string;
  reason?: string;
}

/** رسالة خطأ عربية أو null لو أسباب الإرجاع سليمة. */
export function returnReasonError(items: ReturnReasonItem[]): string | null {
  for (const item of items) {
    const reason = (item.reason ?? '').trim();
    if (reason.length > RETURN_REASON_MAX) {
      return `سبب الإرجاع طويل جدًا للصنف "${(item.name ?? '').slice(0, 30)}" — الحد الأقصى ${RETURN_REASON_MAX} حرف`;
    }
  }
  const total = items.reduce((sum, item) => sum + (item.reason ?? '').trim().length + (item.name ?? '').length + 2, 0);
  if (total > RETURN_REASON_TOTAL_MAX) {
    return `أسباب الإرجاع أطول من المسموح — الحد الأقصى ${RETURN_REASON_TOTAL_MAX} حرف لكل مرتجع`;
  }
  return null;
}

/** تقليص سبب محفوظ قديمًا قبل عرضه أو إعادة استخدامه. */
export function normalizeReturnReason(reason: string | undefined): string | undefined {
  return reason ? reason.slice(0, RETURN_REASON_TOTAL_MAX) : reason;
}
