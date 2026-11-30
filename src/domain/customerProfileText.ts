/**
 * حدود أطوال بيانات ملف العميل (الاسم، العنوان، البريد، الملاحظات).
 */
export const CUSTOMER_PROFILE_LIMITS = {
  name: { max: 80, label: 'اسم العميل' },
  address: { max: 200, label: 'عنوان العميل' },
  email: { max: 120, label: 'البريد الإلكتروني' },
  notes: { max: 500, label: 'ملاحظات العميل' },
} as const;

export type CustomerProfileText = Partial<Record<keyof typeof CUSTOMER_PROFILE_LIMITS, string | null | undefined>>;

export function customerProfileTextError(fields: CustomerProfileText): string | null {
  for (const [field, rule] of Object.entries(CUSTOMER_PROFILE_LIMITS) as Array<[keyof typeof CUSTOMER_PROFILE_LIMITS, { max: number; label: string }]>) {
    const value = fields[field];
    if (typeof value === 'string' && value.trim().length > rule.max) {
      return `${rule.label} طويل جدًا — الحد الأقصى ${rule.max} حرف`;
    }
  }
  return null;
}

export function normalizeCustomerProfileText<T extends CustomerProfileText>(fields: T): T {
  const result: CustomerProfileText = { ...fields };
  for (const [field, rule] of Object.entries(CUSTOMER_PROFILE_LIMITS) as Array<[keyof typeof CUSTOMER_PROFILE_LIMITS, { max: number; label: string }]>) {
    const value = result[field];
    if (typeof value === 'string' && value.length > rule.max) {
      result[field] = value.slice(0, rule.max);
    }
  }
  return result as T;
}

/** البريد اختياري، لكن لو اتكتب لازم يكون بصيغة صحيحة. */
export function customerEmailError(email: string | null | undefined): string | null {
  const value = String(email ?? '').trim();
  if (!value) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return 'البريد الإلكتروني غير صالح';
  }
  return null;
}
