import { describe, expect, it } from 'vitest';
import { REVENUE_CATEGORY_MAX, REVENUE_DESCRIPTION_MAX, normalizeRevenueText, revenueTextError } from '@/domain/revenueText';

describe('revenueTextError', () => {
  it('يقبل وصف وتصنيف عاديين', () => {
    expect(revenueTextError({ description: 'عمولة سامسونج', category: 'عمولات' })).toBeNull();
  });

  it('يرفض وصف 5000 حرف وتصنيف 3000 حرف', () => {
    expect(revenueTextError({ description: 'X'.repeat(5000) })).toContain('وصف الإيراد');
    expect(revenueTextError({ description: 'إيراد', category: 'Y'.repeat(3000) })).toContain('اسم التصنيف');
  });

  it('يقبل الحد الأقصى ويرفض ما بعده', () => {
    expect(revenueTextError({ description: 'X'.repeat(REVENUE_DESCRIPTION_MAX) })).toBeNull();
    expect(revenueTextError({ description: 'X'.repeat(REVENUE_DESCRIPTION_MAX + 1) })).not.toBeNull();
  });

  it('يقصر القيم القديمة عند القراءة', () => {
    const normalized = normalizeRevenueText({ description: 'X'.repeat(5000), category: 'Y'.repeat(3000) });
    expect(normalized.description).toHaveLength(REVENUE_DESCRIPTION_MAX);
    expect(normalized.category).toHaveLength(REVENUE_CATEGORY_MAX);
  });
});
