import { beforeEach, describe, expect, it } from 'vitest';
import { buildShiftSummary } from '@/data/shiftData';
import { toLocalDateKey } from '@/domain/dateKeys';

describe('buildShiftSummary — opening cash', () => {
  beforeEach(() => localStorage.clear());

  it('adds opening cash to the expected cash in the drawer', () => {
    const summary = buildShiftSummary('tester', 0, 'test', 1500);
    expect(summary.openingCash).toBe(1500);
    // لا مبيعات ولا حركة نقدية → المتوقع = العهدة وحدها
    expect(summary.expectedCash).toBe(1500);
    expect(summary.cashDifference).toBe(-1500);
  });

  it('defaults opening cash to zero and ignores negative values', () => {
    expect(buildShiftSummary('tester', 0).openingCash).toBe(0);
    expect(buildShiftSummary('tester', 0).expectedCash).toBe(0);
    expect(buildShiftSummary('tester', 0, 'x', -500).openingCash).toBe(0);
    expect(buildShiftSummary('tester', 0, 'x', Number.NaN).openingCash).toBe(0);
  });

  it('records the shift date as a local date key, not a UTC ISO slice', () => {
    const summary = buildShiftSummary('tester', 0);
    expect(summary.shiftDate).toBe(toLocalDateKey(new Date()));
    expect(summary.shiftDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
