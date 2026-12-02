import { describe, expect, it } from 'vitest';
import { getReportDateRange } from '@/domain/reportDateRange';

describe('getReportDateRange', () => {
  const now = new Date(2026, 11, 2, 1, 30, 0);

  it('defaults this month to the first local calendar day', () => {
    expect(getReportDateRange('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-02' });
  });

  it('uses inclusive calendar week boundaries instead of an eight-day rolling window', () => {
    // 2026-12-02 is Wednesday; the local week starts on Sunday.
    expect(getReportDateRange('week', now)).toEqual({ from: '2026-11-29', to: '2026-12-02' });
  });

  it('keeps multi-month and year filters aligned to calendar starts', () => {
    expect(getReportDateRange('3months', now).from).toBe('2026-10-01');
    expect(getReportDateRange('6months', now).from).toBe('2026-07-01');
    expect(getReportDateRange('year', now).from).toBe('2026-01-01');
  });

  it('keeps today as one local day and all data inclusive from the archive floor', () => {
    expect(getReportDateRange('today', now)).toEqual({ from: '2026-12-02', to: '2026-12-02' });
    expect(getReportDateRange('all', now).from).toBe('2000-01-01');
  });
});
