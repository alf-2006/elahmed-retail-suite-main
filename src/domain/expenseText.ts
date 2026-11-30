/** حد طول وصف المصروف. */
export const EXPENSE_DESCRIPTION_MAX = 200;

/** رسالة خطأ عربية أو null لو الوصف سليم. */
export function expenseDescriptionError(description: string | undefined): string | null {
  if ((description ?? '').trim().length > EXPENSE_DESCRIPTION_MAX) {
    return `وصف المصروف طويل جدًا — الحد الأقصى ${EXPENSE_DESCRIPTION_MAX} حرف`;
  }
  return null;
}

/** تقليص وصف محفوظ قديمًا قبل عرضه. */
export function normalizeExpenseDescription(description: string | undefined): string {
  return (description ?? '').slice(0, EXPENSE_DESCRIPTION_MAX);
}
