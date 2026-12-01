import { describe, expect, it } from 'vitest';
import { isTodayLocal, shiftMonthsClamped, toLocalMonthKey } from '@/domain/dateKeys';

describe('isTodayLocal', () => {
  it('accepts a timestamp from today and rejects old or empty values', () => {
    expect(isTodayLocal(new Date().toISOString())).toBe(true);
    expect(isTodayLocal('2025-01-01T10:00:00.000Z')).toBe(false);
    expect(isTodayLocal('')).toBe(false);
    expect(isTodayLocal(null)).toBe(false);
  });
});

describe('shiftMonthsClamped', () => {
  it('never overflows into the next month when shifting from the 31st', () => {
    const march31 = new Date(2026, 2, 31);
    expect(toLocalMonthKey(shiftMonthsClamped(march31, -1))).toBe('2026-02');
    expect(toLocalMonthKey(shiftMonthsClamped(march31, -5))).toBe('2025-10');
  });

  it('produces six distinct consecutive months for the dashboard chart', () => {
    const months = Array.from({ length: 6 }, (_, i) => toLocalMonthKey(shiftMonthsClamped(new Date(2026, 2, 31), -(5 - i))));
    expect(new Set(months).size).toBe(6);
    expect(months).toEqual(['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03']);
  });
});
