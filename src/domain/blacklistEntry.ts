import { validateCustomerPhone } from '@/domain/customerContact';

/** حدود نصوص قيد القائمة السوداء — تُطبَّق في النموذج وفي طبقة البيانات. */
export const BLACKLIST_TEXT_LIMITS = {
  deviceName: 100,
  ownerName: 80,
  notes: 500,
} as const;

export interface BlacklistTextInput {
  deviceName?: string;
  ownerName?: string;
  ownerPhone?: string;
  notes?: string;
}

/** رسالة خطأ عربية أو null لو البيانات سليمة. */
export function blacklistEntryTextError(entry: BlacklistTextInput): string | null {
  const deviceName = (entry.deviceName ?? '').trim();
  if (deviceName.length > BLACKLIST_TEXT_LIMITS.deviceName) {
    return `اسم الجهاز طويل جدًا — الحد الأقصى ${BLACKLIST_TEXT_LIMITS.deviceName} حرف`;
  }
  if ((entry.ownerName ?? '').trim().length > BLACKLIST_TEXT_LIMITS.ownerName) {
    return `اسم المالك طويل جدًا — الحد الأقصى ${BLACKLIST_TEXT_LIMITS.ownerName} حرف`;
  }
  const phoneError = validateCustomerPhone(entry.ownerPhone ?? '');
  if (phoneError) return phoneError;
  if ((entry.notes ?? '').length > BLACKLIST_TEXT_LIMITS.notes) {
    return `ملاحظات البلاغ طويلة جدًا — الحد الأقصى ${BLACKLIST_TEXT_LIMITS.notes} حرف`;
  }
  return null;
}

/** تقليص القيم القديمة المحفوظة قبل إرجاعها للواجهة. */
export function normalizeBlacklistText<T extends BlacklistTextInput>(entry: T): T {
  return {
    ...entry,
    deviceName: entry.deviceName ? entry.deviceName.slice(0, BLACKLIST_TEXT_LIMITS.deviceName) : entry.deviceName,
    ownerName: entry.ownerName ? entry.ownerName.slice(0, BLACKLIST_TEXT_LIMITS.ownerName) : entry.ownerName,
    notes: entry.notes ? entry.notes.slice(0, BLACKLIST_TEXT_LIMITS.notes) : entry.notes,
  };
}
