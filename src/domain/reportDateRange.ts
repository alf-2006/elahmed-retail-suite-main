import { toLocalDateKey } from '@/domain/dateKeys';

export type ReportDateRange = 'today' | 'week' | 'month' | '3months' | '6months' | 'year' | 'all';

/**
 * Build inclusive calendar ranges from local dates. The application runs in the
 * shop's local timezone (Africa/Cairo in production), so all keys are derived
 * from local calendar fields rather than UTC date prefixes.
 */
export function getReportDateRange(range: ReportDateRange, now = new Date()): { from: string; to: string } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = new Date(today);

  switch (range) {
    case 'today':
      break;
    case 'week':
      from.setDate(from.getDate() - from.getDay());
      break;
    case 'month':
      from.setDate(1);
      break;
    case '3months':
      from.setDate(1);
      from.setMonth(from.getMonth() - 2);
      break;
    case '6months':
      from.setDate(1);
      from.setMonth(from.getMonth() - 5);
      break;
    case 'year':
      from.setMonth(0, 1);
      break;
    case 'all':
      from.setFullYear(2000, 0, 1);
      break;
  }

  return { from: toLocalDateKey(from), to: toLocalDateKey(today) };
}
