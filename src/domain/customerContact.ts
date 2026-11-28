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
