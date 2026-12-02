import { describe, expect, it } from 'vitest';
import { buildCairoChartBuckets, cairoWeekday, inCairoDateRange, shiftCairoDateKey, shiftCairoMonths, toCairoDateKey, toCairoMonthKey } from '@/domain/cairoCalendar';

// Intentionally no process.env.TZ mutation: run from UTC and Africa/Cairo shells.
describe('Cairo calendar helpers', () => {
  it.each([
    ['2025-12-31T21:59:59.999Z', '2025-12-31'],
    ['2025-12-31T22:00:00Z', '2026-01-01'],
    ['2026-06-30T20:59:59.999Z', '2026-06-30'],
    ['2026-06-30T21:00:00Z', '2026-07-01'],
    ['2026-07-01T00:00:00+03:00', '2026-07-01'],
    ['2026-07-01T00:00:00+04:00', '2026-06-30'],
    ['2026-01-01T00:00:00+02:00', '2026-01-01'],
    ['2026-01-01T00:00:00-05:00', '2026-01-01'],
    ['2026-07-01', '2026-07-01'],
    ['2026-01-01', '2026-01-01'],
    ['2026-07-01T00:30:00', '2026-07-01'],
    // IANA Cairo jumps from 23:59 to 01:00 on the last Friday of April.
    ['2026-04-23T21:59:59.999Z', '2026-04-23'],
    ['2026-04-23T22:00:00Z', '2026-04-24'],
    // The repeated 23rd hour at the end of daylight saving is still Thursday.
    ['2026-10-29T20:59:59.999Z', '2026-10-29'],
    ['2026-10-29T21:00:00Z', '2026-10-29'],
    ['2026-10-29T22:00:00Z', '2026-10-30'],
  ])('maps %s to %s', (value, expected) => {
    expect(toCairoDateKey(value)).toBe(expected);
    expect(toCairoMonthKey(value)).toBe(expected.slice(0, 7));
    if (value.endsWith('Z') || /[+-]\d\d:\d\d$/.test(value)) {
      expect(toCairoDateKey(new Date(value))).toBe(expected);
    }
  });

  it.each([null, undefined, '', 'invalid', '2026-02-30', new Date(NaN)])('rejects invalid date %s', value => {
    expect(toCairoDateKey(value)).toBe('');
  });

  it('shifts calendar days across year and 23/25-hour DST days', () => {
    expect(shiftCairoDateKey('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftCairoDateKey('2026-04-25', -1)).toBe('2026-04-24');
    expect(shiftCairoDateKey('2026-10-30', -1)).toBe('2026-10-29');
    expect(shiftCairoDateKey('2026-02-28', 1)).toBe('2026-03-01');
    expect(cairoWeekday('2026-01-01')).toBe(4);
    expect(cairoWeekday('2026-04-24')).toBe(5);
  });

  it('clamps month-end and crosses year/leap-year boundaries without duplicate months', () => {
    expect(shiftCairoMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(shiftCairoMonths('2024-03-31', -1)).toBe('2024-02-29');
    expect(shiftCairoMonths('2026-01-31', -1)).toBe('2025-12-31');
    const months = Array.from({ length: 12 }, (_, i) => shiftCairoMonths('2026-03-31', -(11 - i)).slice(0, 7));
    expect(new Set(months).size).toBe(12);
    expect(months[0]).toBe('2025-04');
    expect(months[11]).toBe('2026-03');
  });

  it('filters inclusive Cairo days for zoned timestamps and unshifted plain dates', () => {
    for (const value of ['2026-04-30T21:00:00Z', '2026-05-01T00:00:00+03:00', '2026-05-01']) {
      expect(inCairoDateRange(value, '2026-05-01', '2026-05-01')).toBe(true);
    }
    expect(inCairoDateRange('2026-04-30T20:59:59.999Z', '2026-05-01', '2026-05-01')).toBe(false);
    expect(inCairoDateRange('2026-05-01T21:00:00Z', '2026-05-01', '2026-05-01')).toBe(false);
    expect(inCairoDateRange(undefined, '2026-05-01', '2026-05-01')).toBe(false);
  });

  it('does not drop the final chart day across the Cairo spring DST jump', () => {
    const buckets = buildCairoChartBuckets('2026-04-01', '2026-05-01');
    expect(buckets).toHaveLength(31);
    expect(buckets.at(-1)).toEqual({ start: '2026-05-01', end: '2026-05-01', label: '1/5', days: 1 });
    expect(new Set(buckets.map(b => b.start)).size).toBe(31);
  });

  it('covers every calendar day with contiguous long-range buckets across DST', () => {
    const buckets = buildCairoChartBuckets('2026-01-01', '2026-12-31');
    expect(buckets[0].start).toBe('2026-01-01');
    expect(buckets.at(-1)?.end).toBe('2026-12-31');
    expect(buckets.reduce((sum, b) => sum + b.days, 0)).toBe(365);
    buckets.slice(1).forEach((bucket, i) => expect(bucket.start).toBe(shiftCairoDateKey(buckets[i].end, 1)));
  });
});
