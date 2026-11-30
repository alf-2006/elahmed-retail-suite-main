import { describe, expect, it } from 'vitest';
import { VOID_REASON_MAX, normalizeVoidReason, voidReasonError } from '@/domain/voidReason';

describe('voidReasonError', () => {
  it('يرفض السبب الفاضي', () => {
    expect(voidReasonError('   ')).toBe('سبب الإلغاء مطلوب');
  });

  it('يقبل سببًا عاديًا والحد الأقصى', () => {
    expect(voidReasonError('خطأ في الفاتورة')).toBeNull();
    expect(voidReasonError('X'.repeat(VOID_REASON_MAX))).toBeNull();
  });

  it('يرفض سبب 5000 حرف', () => {
    expect(voidReasonError('X'.repeat(5000))).toContain('سبب الإلغاء طويل');
  });

  it('يقصر السبب القديم عند القراءة', () => {
    expect(normalizeVoidReason('X'.repeat(5000))).toHaveLength(VOID_REASON_MAX);
  });
});
