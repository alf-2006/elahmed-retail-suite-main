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

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SPAN_DAYS = 366 * 5;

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

function dayLabel(date: Date): string {
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

/**
 * تقسيم الفترة [from, to] لدلاء متتالية بتغطي كل الأيام:
 * - الفترة القصيرة (≤ maxPoints يوم): دلو لكل يوم.
 * - الفترة الطويلة: دلاء أسبوعية بتبدأ من آخر يوم لورا، عشان آخر دلو
 *   ينتهي دائمًا النهارده.
 */
export function buildChartBuckets(from: string, to: string, maxPoints = 62): ChartBucket[] {
  const startDate = parseDateKey(from);
  const endDate = parseDateKey(to);
  if (!startDate || !endDate || startDate > endDate) return [];

  const totalDays = Math.floor((endDate.getTime() - startDate.getTime()) / DAY_MS) + 1;
  const safeDays = Math.min(Math.max(totalDays, 1), MAX_SPAN_DAYS);
  const step = safeDays <= Math.max(1, maxPoints) ? 1 : 7;

  if (step === 1) {
    return Array.from({ length: safeDays }, (_, index) => {
      const date = addDays(startDate, index);
      const key = toDateKey(date);
      return { start: key, end: key, label: dayLabel(date), days: 1 };
    });
  }

  const buckets: ChartBucket[] = [];
  let end = endDate;
  while (end >= startDate) {
    const candidateStart = addDays(end, -(step - 1));
    const bucketStart = candidateStart < startDate ? startDate : candidateStart;
    const days = Math.floor((end.getTime() - bucketStart.getTime()) / DAY_MS) + 1;
    buckets.push({
      start: toDateKey(bucketStart),
      end: toDateKey(end),
      label: dayLabel(bucketStart),
      days,
    });
    end = addDays(bucketStart, -1);
  }
  return buckets.reverse();
}
