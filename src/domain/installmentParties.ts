// ============================================================
// بيانات أطراف عقد التقسيط — تحقق من الاسم والرقم القومي والهاتف
// صفحة التقسيط كانت بتحفظ اسم عميل 3000 حرف ورقم قومي "1" من غير أي تحقق.
// ============================================================

import { CUSTOMER_PROFILE_LIMITS } from './customerProfileText';
import { normalizePhoneDigits, validateCustomerPhone } from '@/domain/customerContact';

export const INSTALLMENT_TEXT_LIMITS = {
  customerName: CUSTOMER_PROFILE_LIMITS.name.max,
  guarantorName: 100,
  productName: 200,
  address: 200,
  notes: 1000,
  nationalId: 14,
  customFieldLabel: 60,
  customFieldValue: 300,
} as const;

export interface InstallmentPartiesInput {
  customerName: string;
  customerIdCard?: string;
  customerPhone?: string;
  customerAddress?: string;
  guarantorName?: string;
  guarantorIdCard?: string;
  guarantorPhone?: string;
  guarantorAddress?: string;
  productName?: string;
  notes?: string;
  customFields?: Array<{ label?: string; value?: string }>;
}

function nationalIdError(value: string, label: string): string | null {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return null;
  const digits = normalizePhoneDigits(trimmed);
  if (!/^\d{14}$/.test(digits)) return `${label} لازم يكون ${INSTALLMENT_TEXT_LIMITS.nationalId} رقم`;
  return null;
}

function lengthError(value: string | undefined, max: number, label: string): string | null {
  if (String(value ?? '').length > max) return `${label} لا يمكن أن يتجاوز ${max} حرف`;
  return null;
}

/** يرجّع رسالة خطأ بالعربي أو null لو بيانات أطراف العقد مقبولة. */
export function installmentPartiesError(input: InstallmentPartiesInput): string | null {
  const customerName = String(input.customerName ?? '').trim();
  if (!customerName) return 'اسم العميل مطلوب';
  if (customerName.length > INSTALLMENT_TEXT_LIMITS.customerName) {
    return `اسم العميل لا يمكن أن يتجاوز ${INSTALLMENT_TEXT_LIMITS.customerName} حرف`;
  }

  const checks: Array<string | null> = [
    nationalIdError(input.customerIdCard ?? '', 'الرقم القومي'),
    validateCustomerPhone(input.customerPhone ?? ''),
    lengthError(input.customerAddress, INSTALLMENT_TEXT_LIMITS.address, 'عنوان العميل'),
    lengthError(input.guarantorName, INSTALLMENT_TEXT_LIMITS.guarantorName, 'اسم الضامن'),
    nationalIdError(input.guarantorIdCard ?? '', 'الرقم القومي للضامن'),
    validateCustomerPhone(input.guarantorPhone ?? ''),
    lengthError(input.guarantorAddress, INSTALLMENT_TEXT_LIMITS.address, 'عنوان الضامن'),
    lengthError(input.productName, INSTALLMENT_TEXT_LIMITS.productName, 'اسم المنتج'),
    lengthError(input.notes, INSTALLMENT_TEXT_LIMITS.notes, 'ملاحظات العقد'),
    ...(input.customFields ?? []).flatMap((field, index) => [
      lengthError(field.label, INSTALLMENT_TEXT_LIMITS.customFieldLabel, `اسم الحقل الإضافي رقم ${index + 1}`),
      lengthError(field.value, INSTALLMENT_TEXT_LIMITS.customFieldValue, `قيمة الحقل الإضافي رقم ${index + 1}`),
    ]),
  ];

  return checks.find((error): error is string => Boolean(error)) ?? null;
}
