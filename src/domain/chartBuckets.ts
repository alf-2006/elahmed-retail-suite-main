// ============================================================
// ELAHMED RETAIL OS — Chart buckets
//
// تقارير الفترة اليومية كانت بترسم 30 يوم بس مهما كانت الفترة المختارة
// (3 شهور/6 شهور/سنة/الكل)، فالشاشة تقول "آخر 6 شهور" والمخطط بيغطي آخر
// شهر واحد. هنا بنقسم الفترة الفعلية على نقط، ولو الفترة طويلة بنجمّعها
// أسبوعيًا بدل ما نقصّها.
// ============================================================

export interface ChartBucket {
  /** أول يوم في الدلو (YYYY-MM-DD) */
  start: string;
  /** آخر يوم في الدلو (YYYY-MM-DD) */
  end: string;
  /** نص المحور الأفقي (يوم/شهر) */
  label: string;
  /** عدد الأيام في الدلو */
  days: number;
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(key ?? ''));
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

// Use UTC solely as a numeric representation of a YYYY-MM-DD calendar day.
// Subtracting host midnights loses one day when a bucket crosses spring DST.
function calendarDate(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const date = new Date(`${key}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== key ? null : date;
}
function shiftKey(key: string, days: number): string {
  const date = calendarDate(key)!;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Same reporting bucket policy, with no host-midnight/DST millisecond rounding. */
export function buildChartBuckets(from: string, to: string, maxPoints = 62): ChartBucket[] {
  const start = calendarDate(from);
  const end = calendarDate(to);
  if (!start || !end || from > to) return [];
  const totalDays = (end.getTime() - start.getTime()) / 86_400_000 + 1;
  const safeDays = Math.min(totalDays, 366 * 5);
  const step = safeDays <= Math.max(1, maxPoints) ? 1 : 7;
  const label = (key: string) => `${Number(key.slice(8, 10))}/${Number(key.slice(5, 7))}`;
  if (step === 1) {
    return Array.from({ length: safeDays }, (_, i) => {
      const key = shiftKey(from, i);
      return { start: key, end: key, label: label(key), days: 1 };
    });
  }
  const buckets: ChartBucket[] = [];
  let cursor = to;
  while (cursor >= from) {
    const candidate = shiftKey(cursor, -(step - 1));
    const bucketStart = candidate < from ? from : candidate;
    const days = (calendarDate(cursor)!.getTime() - calendarDate(bucketStart)!.getTime()) / 86_400_000 + 1;
    buckets.push({ start: bucketStart, end: cursor, label: label(bucketStart), days });
    cursor = shiftKey(bucketStart, -1);
  }
  return buckets.reverse();
}
