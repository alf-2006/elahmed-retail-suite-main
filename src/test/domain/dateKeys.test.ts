import { describe, expect, it } from 'vitest';
import { shiftMonthsClamped, toLocalDateKey, toLocalMonthKey } from '@/domain/dateKeys';

describe('toLocalDateKey', () => {
  it('keeps plain calendar dates untouched regardless of timezone', () => {
    expect(toLocalDateKey('2026-11-01')).toBe('2026-11-01');
    expect(toLocalDateKey('2026-01-31')).toBe('2026-01-31');
  });

  it('converts full timestamps to the local day', () => {
    const local = new Date(2026, 10, 30, 1, 15, 0);
    expect(toLocalDateKey(local.toISOString())).toBe('2026-11-30');
    expect(toLocalDateKey(local)).toBe('2026-11-30');
    expect(toLocalMonthKey(local.toISOString())).toBe('2026-11');
  });

  it('returns an empty key for missing or invalid values', () => {
    expect(toLocalDateKey('')).toBe('');
    expect(toLocalDateKey(undefined)).toBe('');
    expect(toLocalDateKey('not-a-date')).toBe('');
  });
});

describe('shiftMonthsClamped', () => {
  it('keeps 31 March one month back on 28 February', () => {
    const d = shiftMonthsClamped(new Date(2026, 2, 31, 12, 0, 0), -1);
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 1, 28]);
  });

  it('clamps to 29 February in a leap year and keeps normal days intact', () => {
    const leap = shiftMonthsClamped(new Date(2028, 2, 31), -1);
    expect([leap.getMonth(), leap.getDate()]).toEqual([1, 29]);
    const normal = shiftMonthsClamped(new Date(2026, 10, 15), -3);
    expect([normal.getFullYear(), normal.getMonth(), normal.getDate()]).toEqual([2026, 7, 15]);
  });

  it('rolls over the year boundary', () => {
    const d = shiftMonthsClamped(new Date(2026, 0, 31), -1);
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2025, 11, 31]);
  });
});
