import { describe, expect, it } from 'vitest';
import { toLocalDateKey, toLocalMonthKey } from '@/domain/dateKeys';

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
