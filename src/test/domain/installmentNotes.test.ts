import { describe, expect, it } from 'vitest';
import { buildPaymentNote } from '@/domain/installmentNotes';

describe('buildPaymentNote', () => {
  it('replaces the prefilled "دفعة القسط رقم N" note with the real FIFO months', () => {
    expect(buildPaymentNote('دفعة القسط رقم 1', '3')).toBe('دفعة للأقساط المنقضية آلياً: 3');
    expect(buildPaymentNote('دفعة للقسط رقم 2', '4 و 5')).toBe('دفعة للأقساط المنقضية آلياً: 4 و 5');
  });

  it('uses the allocation note when no note is given', () => {
    expect(buildPaymentNote('', '1')).toBe('دفعة للأقساط المنقضية آلياً: 1');
    expect(buildPaymentNote(undefined, '2')).toBe('دفعة للأقساط المنقضية آلياً: 2');
  });

  it('keeps a custom note and appends the allocation', () => {
    expect(buildPaymentNote('دفعة من العميل', '6')).toBe('دفعة من العميل (توجيه آلي للأقساط: 6)');
  });

  it('does not append twice', () => {
    const once = buildPaymentNote('دفعة من العميل', '6');
    expect(buildPaymentNote(once, '6')).toBe(once);
  });
});
