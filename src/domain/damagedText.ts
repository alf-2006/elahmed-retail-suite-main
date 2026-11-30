/** حدود نصوص عنصر الهالك. */
export const DAMAGED_TEXT_LIMITS = {
  productName: 120,
  reason: 500,
} as const;

export interface DamagedTextInput {
  productName?: string;
  reason?: string;
}

/** رسالة خطأ عربية أو null لو النصوص سليمة. */
export function damagedTextError(item: DamagedTextInput): string | null {
  if ((item.productName ?? '').trim().length > DAMAGED_TEXT_LIMITS.productName) {
    return `اسم المنتج طويل جدًا — الحد الأقصى ${DAMAGED_TEXT_LIMITS.productName} حرف`;
  }
  if ((item.reason ?? '').length > DAMAGED_TEXT_LIMITS.reason) {
    return `سبب الهلاك طويل جدًا — الحد الأقصى ${DAMAGED_TEXT_LIMITS.reason} حرف`;
  }
  return null;
}

/** تقليص القيم القديمة المحفوظة قبل عرضها. */
export function normalizeDamagedText<T extends DamagedTextInput>(item: T): T {
  return {
    ...item,
    productName: item.productName ? item.productName.slice(0, DAMAGED_TEXT_LIMITS.productName) : item.productName,
    reason: item.reason ? item.reason.slice(0, DAMAGED_TEXT_LIMITS.reason) : item.reason,
  };
}
