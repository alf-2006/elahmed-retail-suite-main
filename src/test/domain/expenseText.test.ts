import { describe, expect, it } from 'vitest';
import { EXPENSE_DESCRIPTION_MAX, expenseDescriptionError, normalizeExpenseDescription } from '@/domain/expenseText';

describe('expenseDescriptionError', () => {
  it('يقبل وصف عادي ويقبل الحد الأقصى', () => {
    expect(expenseDescriptionError('إيجار الشهر')).toBeNull();
    expect(expenseDescriptionError('X'.repeat(EXPENSE_DESCRIPTION_MAX))).toBeNull();
  });

  it('يرفض وصف 5000 حرف', () => {
    expect(expenseDescriptionError('X'.repeat(5000))).toContain('وصف المصروف طويل');
  });

  it('يقصر الوصف القديم عند القراءة', () => {
    expect(normalizeExpenseDescription('X'.repeat(5000))).toHaveLength(EXPENSE_DESCRIPTION_MAX);
  });
});
