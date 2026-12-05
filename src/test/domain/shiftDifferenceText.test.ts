import { describe, expect, it } from 'vitest';
import { shiftDifferenceMessage } from '@/domain/shiftDifferenceText';

describe('shiftDifferenceMessage', () => {
  it('يشرح العجز بقيمته ويطلب سبب الفرق', () => {
    expect(shiftDifferenceMessage(-1250)).toBe('عجز في الصندوق بقيمة ١٬٢٥٠ ج.م. راجع الحركات واكتب سبب الفرق قبل الإقفال.');
  });

  it('يفرق الزيادة عن العجز', () => {
    expect(shiftDifferenceMessage(300)).toBe('زيادة في الصندوق بقيمة ٣٠٠ ج.م. راجع الحركات واكتب سبب الفرق قبل الإقفال.');
  });

  it('يذكر التطابق عندما لا يوجد فرق', () => {
    expect(shiftDifferenceMessage(0)).toBe('الرصيد الفعلي مطابق للرصيد المتوقع.');
  });
});
