// ============================================================
// نصوص الجهاز المستعمل — حد أقصى لكل حقل
// صفحة الأجهزة المستعملة كانت بتحفظ اسم 3000 حرف ووصف 5000 حرف.
// ============================================================

export const USED_DEVICE_TEXT_LIMITS = {
  name: 100,
  model: 100,
  serialNumber: 50,
  color: 40,
  storage: 30,
  ram: 30,
  condition: 500,
  description: 1000,
} as const;

export type UsedDeviceTextInput = Partial<Record<keyof typeof USED_DEVICE_TEXT_LIMITS, string | null | undefined>>;

const LABELS: Record<keyof typeof USED_DEVICE_TEXT_LIMITS, string> = {
  name: 'اسم الجهاز',
  model: 'موديل الجهاز',
  serialNumber: 'السيريال',
  color: 'اللون',
  storage: 'المساحة',
  ram: 'الرام',
  condition: 'حالة الجهاز',
  description: 'وصف الجهاز',
};

/** يرجّع رسالة خطأ بالعربي أو null. يتحقق فقط من الحقول الموجودة (تحديث جزئي). */
export function usedDeviceTextError(device: UsedDeviceTextInput): string | null {
  for (const key of Object.keys(USED_DEVICE_TEXT_LIMITS) as Array<keyof typeof USED_DEVICE_TEXT_LIMITS>) {
    const value = device[key];
    if (typeof value !== 'string') continue;
    if (key === 'name' && value.trim().length === 0) return 'اسم الجهاز مطلوب';
    if (value.length > USED_DEVICE_TEXT_LIMITS[key]) {
      return `${LABELS[key]} لا يمكن أن يتجاوز ${USED_DEVICE_TEXT_LIMITS[key]} حرف`;
    }
  }
  return null;
}
