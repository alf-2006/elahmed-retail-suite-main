import { describe, expect, it } from 'vitest';
import { formatExcelDate } from '@/services/excelService';

describe('formatExcelDate', () => {
  it('exports ISO dates instead of Arabic-Indic digits so Excel can sort and filter', () => {
    expect(formatExcelDate('2026-11-28T10:15:00.000Z')).toBe('2026-11-28');
  });

  it('keeps empty values untouched', () => {
    expect(formatExcelDate('')).toBe('');
    expect(formatExcelDate(null)).toBeNull();
    expect(formatExcelDate(undefined)).toBeUndefined();
  });

  it('returns the original value when it is not a date', () => {
    expect(formatExcelDate('غير محدد')).toBe('غير محدد');
  });
});
