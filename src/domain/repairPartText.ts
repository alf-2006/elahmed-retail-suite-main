/**
 * حدود أطوال الحقول النصية لقطع غيار الصيانة.
 */
export const REPAIR_PART_TEXT_LIMITS = {
  name: { max: 150, label: 'اسم القطعة' },
  category: { max: 80, label: 'التصنيف' },
  sku: { max: 50, label: 'SKU' },
  brand: { max: 80, label: 'الماركة' },
  compatible_models: { max: 300, label: 'الموديلات المتوافقة' },
  barcode: { max: 100, label: 'الباركود' },
  color: { max: 50, label: 'اللون' },
  location: { max: 50, label: 'مكان التخزين' },
  notes: { max: 1000, label: 'الملاحظات' },
} as const;

export type RepairPartTextField = keyof typeof REPAIR_PART_TEXT_LIMITS;

export type RepairPartTextFields = Partial<Record<RepairPartTextField, string | null | undefined>>;

export function repairPartTextError(fields: RepairPartTextFields): string | null {
  for (const [field, rule] of Object.entries(REPAIR_PART_TEXT_LIMITS) as Array<[RepairPartTextField, { max: number; label: string }]>) {
    const value = fields[field];
    if (typeof value === 'string' && value.trim().length > rule.max) {
      return `${rule.label} طويل جدًا — الحد الأقصى ${rule.max} حرف`;
    }
  }
  return null;
}

export function normalizeRepairPartText<T extends RepairPartTextFields>(fields: T): T {
  const result: RepairPartTextFields = { ...fields };
  for (const [field, rule] of Object.entries(REPAIR_PART_TEXT_LIMITS) as Array<[RepairPartTextField, { max: number; label: string }]>) {
    const value = result[field];
    if (typeof value === 'string' && value.length > rule.max) {
      result[field] = value.slice(0, rule.max);
    }
  }
  return result as T;
}
