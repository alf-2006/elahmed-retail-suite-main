// ============================================================
// بيانات الشريك — تحقق من الاسم والهاتف
// صفحة الشركاء كانت بتحفظ اسم 3000 حرف وهاتف "abcdefghij" من غير أي تحقق.
// ============================================================

import { validateCustomerPhone } from '@/domain/customerContact';

export const PARTNER_TEXT_LIMITS = {
  name: 60,
  notes: 500,
} as const;

export interface PartnerProfileInput {
  name: string;
  phone?: string;
  notes?: string;
}

/** يرجّع رسالة خطأ بالعربي أو null لو بيانات الشريك مقبولة. */
export function partnerProfileError(partner: PartnerProfileInput): string | null {
  const name = String(partner.name ?? '').trim();
  if (!name) return 'اسم الشريك مطلوب';
  if (name.length > PARTNER_TEXT_LIMITS.name) {
    return `اسم الشريك لا يمكن أن يتجاوز ${PARTNER_TEXT_LIMITS.name} حرف`;
  }

  const phoneError = validateCustomerPhone(partner.phone ?? '');
  if (phoneError) return phoneError;

  if (String(partner.notes ?? '').length > PARTNER_TEXT_LIMITS.notes) {
    return `ملاحظات الشريك لا يمكن أن تتجاوز ${PARTNER_TEXT_LIMITS.notes} حرف`;
  }

  return null;
}
