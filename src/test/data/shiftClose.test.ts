import { describe, expect, it } from 'vitest';
import { validateShiftClose } from '@/data/shiftData';

describe('validateShiftClose', () => {
  it('rejects a negative cash amount', () => {
    expect(validateShiftClose(-500, -500, 'ملاحظة')).toContain('سالب');
  });

  it('rejects NaN', () => {
    expect(validateShiftClose(Number.NaN, 0, '')).not.toBeNull();
  });

  it('requires a note when there is a drawer difference', () => {
    expect(validateShiftClose(1500, -300, '')).toContain('ملاحظة');
    expect(validateShiftClose(1500, 200, '   ')).toContain('ملاحظة');
    expect(validateShiftClose(1500, -300, 'نقص 300 جنيه')).toBeNull();
  });

  it('rejects a cash amount above the maximum', () => {
    expect(validateShiftClose(1e15, 0, '')).toContain('لا يمكن أن يتجاوز');
    expect(validateShiftClose(Number.POSITIVE_INFINITY, 0, '')).not.toBeNull();
    expect(validateShiftClose(100_000_000, 0, '')).toBeNull();
  });
  it('rejects notes longer than 500 characters', () => {
    expect(validateShiftClose(1500, -300, 'ن'.repeat(501))).toContain('500');
    expect(validateShiftClose(1500, -300, 'ن'.repeat(500))).toBeNull();
  });
  it('accepts a matching drawer without notes', () => {
    expect(validateShiftClose(2000, 0, '')).toBeNull();
    expect(validateShiftClose(0, 0, '')).toBeNull();
  });
});
