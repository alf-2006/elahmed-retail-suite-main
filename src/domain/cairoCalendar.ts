export { buildChartBuckets as buildCairoChartBuckets } from '@/domain/chartBuckets';

/** Reporting/shop calendar; deliberately separate from the device-local helpers. */
export const CAIRO_TIME_ZONE = 'Africa/Cairo';
const PLAIN_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const cairoDate = new Intl.DateTimeFormat('en-US', {
  timeZone: CAIRO_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});

function calendarDate(key: string): Date | null {
  if (!PLAIN_DATE.test(key)) return null;
  const date = new Date(`${key}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== key ? null : date;
}

/** Zoned timestamps are instants; plain dates (and legacy unzoned datetimes) are calendar values. */
export function toCairoDateKey(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    if (PLAIN_DATE.test(value)) return calendarDate(value) ? value : '';
    // Do not let Date parse a legacy wall-clock datetime in the host timezone.
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)) {
      const key = value.slice(0, 10);
      return calendarDate(key) ? key : '';
    }
  }
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  const parts = cairoDate.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function toCairoMonthKey(value: string | Date | null | undefined): string {
  return toCairoDateKey(value).slice(0, 7);
}

/** UTC here represents calendar arithmetic only, never the shop's midnight instant. */
export function shiftCairoDateKey(key: string, days: number): string {
  const date = calendarDate(key);
  if (!date) return '';
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function shiftCairoMonths(key: string, months: number): string {
  const date = calendarDate(key);
  if (!date) return '';
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const end = new Date(date);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(day, end.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

export function cairoWeekday(key: string): number {
  return calendarDate(key)?.getUTCDay() ?? NaN;
}

export function inCairoDateRange(value: string | null | undefined, from: string, to: string): boolean {
  const key = toCairoDateKey(value);
  return key !== '' && key >= from && key <= to;
}
