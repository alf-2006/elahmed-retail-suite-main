import { describe, expect, it } from 'vitest';
import { DAMAGED_TEXT_LIMITS, damagedTextError, normalizeDamagedText } from '@/domain/damagedText';

describe('damagedTextError', () => {
  it('يقبل بيانات عادية', () => {
    expect(damagedTextError({ productName: 'كابل شاحن', reason: 'قطع' })).toBeNull();
  });

  it('يرفض اسم 3000 حرف وسبب 5000 حرف', () => {
    expect(damagedTextError({ productName: 'X'.repeat(3000) })).toContain('اسم المنتج طويل');
    expect(damagedTextError({ productName: 'كابل', reason: 'Y'.repeat(5000) })).toContain('سبب الهلاك');
  });

  it('يقبل الحد الأقصى ويرفض ما بعده', () => {
    expect(damagedTextError({ productName: 'X'.repeat(DAMAGED_TEXT_LIMITS.productName) })).toBeNull();
    expect(damagedTextError({ productName: 'X'.repeat(DAMAGED_TEXT_LIMITS.productName + 1) })).not.toBeNull();
  });

  it('يقصر القيم القديمة عند القراءة', () => {
    const normalized = normalizeDamagedText({ productName: 'X'.repeat(3000), reason: 'Y'.repeat(5000) });
    expect(normalized.productName).toHaveLength(DAMAGED_TEXT_LIMITS.productName);
    expect(normalized.reason).toHaveLength(DAMAGED_TEXT_LIMITS.reason);
  });
});
