/** حدود نصوص الإيرادات الأخرى. */
export const REVENUE_DESCRIPTION_MAX = 200;
export const REVENUE_CATEGORY_MAX = 50;

export interface RevenueTextInput {
  description?: string;
  category?: string;
}

/** رسالة خطأ عربية أو null لو النصوص سليمة. */
export function revenueTextError(item: RevenueTextInput): string | null {
  if ((item.description ?? '').trim().length > REVENUE_DESCRIPTION_MAX) {
    return `وصف الإيراد طويل جدًا — الحد الأقصى ${REVENUE_DESCRIPTION_MAX} حرف`;
  }
  if ((item.category ?? '').trim().length > REVENUE_CATEGORY_MAX) {
    return `اسم التصنيف طويل جدًا — الحد الأقصى ${REVENUE_CATEGORY_MAX} حرف`;
  }
  return null;
}

/** تقليص القيم القديمة المحفوظة قبل عرضها. */
export function normalizeRevenueText<T extends RevenueTextInput>(item: T): T {
  return {
    ...item,
    description: item.description ? item.description.slice(0, REVENUE_DESCRIPTION_MAX) : item.description,
    category: item.category ? item.category.slice(0, REVENUE_CATEGORY_MAX) : item.category,
  };
}
