/** حد طول سبب إلغاء الفاتورة. */
export const VOID_REASON_MAX = 300;

/** رسالة خطأ عربية أو null لو السبب سليم. */
export function voidReasonError(reason: string | undefined): string | null {
  const trimmed = (reason ?? '').trim();
  if (!trimmed) return 'سبب الإلغاء مطلوب';
  if (trimmed.length > VOID_REASON_MAX) {
    return `سبب الإلغاء طويل جدًا — الحد الأقصى ${VOID_REASON_MAX} حرف`;
  }
  return null;
}

/** تقليص سبب محفوظ قديمًا قبل عرضه. */
export function normalizeVoidReason(reason: string | undefined): string | undefined {
  return reason ? reason.slice(0, VOID_REASON_MAX) : reason;
}
