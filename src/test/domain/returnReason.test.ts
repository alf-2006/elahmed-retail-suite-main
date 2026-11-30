import { describe, expect, it } from 'vitest';
import { RETURN_REASON_MAX, normalizeReturnReason, returnReasonError } from '@/domain/returnReason';

describe('returnReasonError', () => {
  it('يقبل سبب عادي', () => {
    expect(returnReasonError([{ name: 'iPhone', reason: 'عيب مصنعي' }])).toBeNull();
  });

  it('يرفض سبب 5000 حرف', () => {
    expect(returnReasonError([{ name: 'iPhone', reason: 'X'.repeat(5000) }])).toContain('سبب الإرجاع طويل');
  });

  it('يقبل الحد الأقصى ويرفض ما بعده', () => {
    expect(returnReasonError([{ name: 'iPhone', reason: 'X'.repeat(RETURN_REASON_MAX) }])).toBeNull();
    expect(returnReasonError([{ name: 'iPhone', reason: 'X'.repeat(RETURN_REASON_MAX + 1) }])).not.toBeNull();
  });

  it('يقصر الأسباب القديمة عند القراءة', () => {
    expect(normalizeReturnReason('X'.repeat(5000))).toHaveLength(2000);
  });
});
