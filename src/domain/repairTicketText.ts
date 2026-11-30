// ============================================================
// بيانات تذكرة الصيانة — تحقق من طول النصوص والهاتف
// صفحة الصيانة كانت بتحفظ اسم عميل 3000 حرف وهاتف "abc" ووصف عطل 5000 حرف.
// ============================================================

import { validateCustomerPhone } from '@/domain/customerContact';

export const REPAIR_TICKET_TEXT_LIMITS = {
  customerName: 100,
  deviceModel: 100,
  deviceBrand: 50,
  issueDescription: 2000,
  internalNotes: 1000,
  accessories: 200,
  passcode: 50,
  imeiOrSerial: 40,
} as const;

type TicketTextFields = Partial<Record<keyof typeof REPAIR_TICKET_TEXT_LIMITS, string>> & {
  customer_phone?: string;
};

const LABELS: Record<keyof typeof REPAIR_TICKET_TEXT_LIMITS, string> = {
  customerName: 'اسم العميل',
  deviceModel: 'موديل الجهاز',
  deviceBrand: 'ماركة الجهاز',
  issueDescription: 'وصف العطل',
  internalNotes: 'الملاحظات الداخلية',
  accessories: 'الملحقات',
  passcode: 'كلمة سر الجهاز',
  imeiOrSerial: 'السيريال/IMEI',
};

/** يرجّع رسالة خطأ بالعربي أو null. يتحقق فقط من الحقول الموجودة (تحديث جزئي). */
export function repairTicketTextError(ticket: TicketTextFields): string | null {
  for (const key of Object.keys(REPAIR_TICKET_TEXT_LIMITS) as Array<keyof typeof REPAIR_TICKET_TEXT_LIMITS>) {
    const value = ticket[key];
    if (typeof value !== 'string') continue;
    if (key === 'customerName' && value.trim().length === 0) return 'اسم العميل مطلوب';
    if (value.length > REPAIR_TICKET_TEXT_LIMITS[key]) {
      return `${LABELS[key]} لا يمكن أن يتجاوز ${REPAIR_TICKET_TEXT_LIMITS[key]} حرف`;
    }
  }

  if (typeof ticket.customer_phone === 'string') {
    const phoneError = validateCustomerPhone(ticket.customer_phone);
    if (phoneError) return phoneError;
  }

  return null;
}
