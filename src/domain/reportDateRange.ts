import { cairoWeekday, shiftCairoDateKey, shiftCairoMonths, toCairoDateKey } from '@/domain/cairoCalendar';

export type ReportDateRange = 'today' | 'week' | 'month' | '3months' | '6months' | 'year' | 'all';

/** Inclusive shop-calendar ranges, independent of the device timezone. */
export function getReportDateRange(range: ReportDateRange, now = new Date()): { from: string; to: string } {
  const today = toCairoDateKey(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  let from = today;
  switch (range) {
    case 'today':
      break;
    case 'week':
      from = shiftCairoDateKey(today, -cairoWeekday(today));
      break;
    case 'month':
      from = monthStart;
      break;
    case '3months':
      from = shiftCairoMonths(monthStart, -2);
      break;
    case '6months':
      from = shiftCairoMonths(monthStart, -5);
      break;
    case 'year':
      from = `${today.slice(0, 4)}-01-01`;
      break;
    case 'all':
      from = '2000-01-01';
      break;
  }
  return { from, to: today };
}
