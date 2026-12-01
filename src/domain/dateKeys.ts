// ============================================================
// مفاتيح التاريخ/الشهر بالتوقيت المحلي للجهاز
// تواريخ اليوم فقط (YYYY-MM-DD) تُترك كما هي لأنها بلا منطقة زمنية،
// أما الطوابع الزمنية الكاملة فتتحول إلى اليوم المحلي بدل UTC.
// ============================================================

const pad2 = (value: number): string => String(value).padStart(2, '0');
const PLAIN_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toLocalDateKey(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const plain = PLAIN_DATE.exec(value.slice(0, 10));
    if (plain && value.length <= 10) return value.slice(0, 10);
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return plain ? value.slice(0, 10) : '';
    return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  }
  if (Number.isNaN(value.getTime())) return '';
  return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
}

/** هل الطابع الزمني واقع في اليوم المحلي الحالي؟ */
export function isTodayLocal(value: string | Date | null | undefined): boolean {
  const key = toLocalDateKey(value);
  return key !== '' && key === toLocalDateKey(new Date());
}
export function toLocalMonthKey(value: string | Date | null | undefined): string {
  return toLocalDateKey(value).slice(0, 7);
}

/**
 * إضافة/طرح أشهر مع تثبيت اليوم على آخر يوم في الشهر الناتج.
 * new Date(2026, 2, 31) ثم setMonth(-1) كانت تنتج 3 مارس بدل 28 فبراير.
 */
export function shiftMonthsClamped(date: Date, months: number): Date {
  const year = date.getFullYear();
  const month = date.getMonth() + months;
  const day = date.getDate();
  const target = new Date(year, month, 1);
  const daysInTarget = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, daysInTarget));
  return target;
}
