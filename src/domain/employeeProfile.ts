// ============================================================
// بيانات الموظف — تحقق من الاسم والهاتف
// صفحة الموظفين كانت بتحفظ اسم 3000 حرف وهاتف "abc" من غير أي تحقق.
// ============================================================

import { validateCustomerPhone } from '@/domain/customerContact';

export const EMPLOYEE_TEXT_LIMITS = {
  name: 80,
  notes: 500,
} as const;

export interface EmployeeProfileInput {
  name?: string;
  phone?: string;
  notes?: string;
}

/** يرجّع رسالة خطأ بالعربي أو null لو بيانات الموظف مقبولة. */
export function employeeProfileError(employee: EmployeeProfileInput): string | null {
  // التحديث الجزئي (مثل أرشفة الموظف) بيبعت حقول قليلة بس — نتحقق من اللي اتبعت فقط.
  if (employee.name !== undefined) {
    const name = String(employee.name).trim();
    if (!name) return 'الاسم مطلوب';
    if (name.length > EMPLOYEE_TEXT_LIMITS.name) {
      return `اسم الموظف لا يمكن أن يتجاوز ${EMPLOYEE_TEXT_LIMITS.name} حرف`;
    }
  }

  if (employee.phone !== undefined) {
    const phoneError = validateCustomerPhone(employee.phone);
    if (phoneError) return phoneError;
  }

  if (String(employee.notes ?? '').length > EMPLOYEE_TEXT_LIMITS.notes) {
    return `ملاحظات الموظف لا يمكن أن تتجاوز ${EMPLOYEE_TEXT_LIMITS.notes} حرف`;
  }

  return null;
}
