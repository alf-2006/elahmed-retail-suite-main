// ============================================================
// بيانات اتصال العميل — تطبيع وأرقام تحقق
// صفحة العملاء كانت بتحفظ أي حاجة في خانة الهاتف (مثل "abc") من غير أي تحقق.
// ============================================================

const ARABIC_INDIC = /[\u0660-\u0669]/g;
const EXTENDED_ARABIC_INDIC = /[\u06F0-\u06F9]/g;

/** يحوّل الأرقام العربية-الهندية لأرقام لاتينية ويشيل المسافات والشرطات. */
export function normalizePhoneDigits(value: string): string {
  return String(value ?? '')
    .replace(ARABIC_INDIC, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(EXTENDED_ARABIC_INDIC, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\s\-().]/g, '');
}

/**
 * يرجّع رسالة خطأ بالعربي أو null لو الرقم مقبول.
 * الهاتف اختياري، لكن لو اتكتب لازم يكون أرقام (مع + اختيارية) من 7 لـ 15 رقم.
 */
export function validateCustomerPhone(phone: string): string | null {
  const trimmed = String(phone ?? '').trim();
  if (!trimmed) return null;

  const normalized = normalizePhoneDigits(trimmed);
  if (!/^\+?\d{7,15}$/.test(normalized)) {
    return 'رقم الهاتف غير صالح — اكتب الأرقام فقط (7 أرقام على الأقل)';
  }

  return null;
}

export const CUSTOMER_TEXT_LIMITS = { name: 100, address: 200, notes: 500, email: 120 } as const;

export interface CustomerProfileLike {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

/** تحقق كامل لبيانات العميل/المورد: الاسم مطلوب ومحدود، والهاتف والإيميل والعنوان والملاحظات محدودة. */
export function customerProfileError(data: CustomerProfileLike): string | null {
  const name = String(data.name ?? '').trim();
  if (!name) return 'الاسم مطلوب';
  if (name.length > CUSTOMER_TEXT_LIMITS.name) return `الاسم أطول من اللازم (${CUSTOMER_TEXT_LIMITS.name} حرف كحد أقصى)`;
  const phoneError = validateCustomerPhone(String(data.phone ?? ''));
  if (phoneError) return phoneError;
  const email = String(data.email ?? '').trim();
  if (email) {
    if (email.length > CUSTOMER_TEXT_LIMITS.email) return `البريد الإلكتروني أطول من اللازم (${CUSTOMER_TEXT_LIMITS.email} حرف كحد أقصى)`;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'البريد الإلكتروني غير صالح';
  }
  if (String(data.address ?? '').trim().length > CUSTOMER_TEXT_LIMITS.address) return `العنوان أطول من اللازم (${CUSTOMER_TEXT_LIMITS.address} حرف كحد أقصى)`;
  if (String(data.notes ?? '').trim().length > CUSTOMER_TEXT_LIMITS.notes) return `الملاحظات أطول من اللازم (${CUSTOMER_TEXT_LIMITS.notes} حرف كحد أقصى)`;
  return null;
}

/**
 * رقم الهاتف بصيغة موحّدة للمقارنة والتخزين: أرقام لاتينية بدون مسافات/شرطات،
 * والصيغة الدولية المصرية (+20 / 0020 / 20…) تتحول لصيغة محلية تبدأ بـ 0.
 * نفس الرقم لو اتكتب بأي شكل لازم يطابق نفس العميل.
 */
export function normalizeCustomerPhone(phone?: string | null): string | undefined {
  const compact = normalizePhoneDigits(String(phone ?? ''));
  if (!compact) return undefined;
  let value = compact;
  if (value.startsWith('+20')) value = `0${value.slice(3)}`;
  else if (value.startsWith('0020')) value = `0${value.slice(4)}`;
  else if (value.startsWith('20') && value.length === 12) value = `0${value.slice(2)}`;
  return value || undefined;
}

export function sameCustomerPhone(a?: string | null, b?: string | null): boolean {
  const left = normalizeCustomerPhone(a);
  const right = normalizeCustomerPhone(b);
  return Boolean(left) && left === right;
}
