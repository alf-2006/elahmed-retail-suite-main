import { describe, expect, it } from 'vitest';
import { summarizeDayRevenue } from '@/domain/calculations/dayRevenue';
import { getReportDateRange } from '@/domain/reportDateRange';
import type { ReturnRecord, Sale } from '@/domain/types';

// Run the identical assertions with TZ=UTC and TZ=Africa/Cairo outside Vitest.
// No test changes process.env.TZ or derives expectations from the host clock.
const sale = (date: string, total = 100): Sale => ({
  id: date, date, total, items: [], status: 'active', voidedAt: null,
} as unknown as Sale);
const refund = (date: string): ReturnRecord => ({
  id: date, date, totalRefund: 25, items: [],
} as unknown as ReturnRecord);

describe('Cairo reporting calendar regression (host timezone independent)', () => {
  it.each([
    ['winter/year boundary (+02 IANA)', '2025-12-31T22:00:00Z', '2026-01-01', '2025-12-31'],
    ['summer/month boundary (+03 IANA)', '2026-04-30T21:00:00Z', '2026-05-01', '2026-04-30'],
    ['explicit non-Cairo offset', '2026-05-01T00:00:00+04:00', '2026-04-30', '2026-05-01'],
  ])('%s: sales and refunds use Cairo day', (_, instant, day, otherDay) => {
    const sold = sale(instant);
    expect(summarizeDayRevenue([sold], [refund(instant)], [sold], day)).toEqual({
      gross: 100, refund: 25, net: 75, invoices: 1,
    });
    expect(summarizeDayRevenue([sold], [refund(instant)], [sold], otherDay)).toEqual({
      gross: 0, refund: 0, net: 0, invoices: 0,
    });
  });

  it('preserves plain dates as calendar dates rather than instants', () => {
    const sold = sale('2026-05-01');
    expect(summarizeDayRevenue([sold], [refund('2026-05-01')], [sold], '2026-05-01').net).toBe(75);
    expect(summarizeDayRevenue([sold], [], [sold], '2026-04-30').invoices).toBe(0);
  });

  it.each([
    ['2025-12-31T22:00:00Z', '2026-01-01', '2026-01-01', '2025-12-28', '2025-11-01', '2025-08-01', '2026-01-01'],
    ['2026-04-30T21:00:00Z', '2026-05-01', '2026-05-01', '2026-04-26', '2026-03-01', '2025-12-01', '2026-01-01'],
  ])('all ranges at Cairo midnight %s', (instant, today, month, week, three, six, year) => {
    const now = new Date(instant);
    for (const [range, from] of [
      ['today', today], ['month', month], ['week', week], ['3months', three],
      ['6months', six], ['year', year], ['all', '2000-01-01'],
    ] as const) {
      expect(getReportDateRange(range, now), range).toEqual({ from, to: today });
    }
  });

  it.each([
    ['2025-12-31T21:59:59.999Z', '2025-12-31'],
    ['2026-04-30T20:59:59.999Z', '2026-04-30'],
  ])('last instant before Cairo midnight %s stays yesterday', (instant, day) => {
    expect(getReportDateRange('today', new Date(instant))).toEqual({ from: day, to: day });
    expect(summarizeDayRevenue([sale(instant)], [], [], day).invoices).toBe(1);
  });
});
