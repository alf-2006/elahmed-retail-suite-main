/**
 * حدود أطوال الحقول النصية لأصناف المخزون (موبيلات، كمبيوترات، أجهزة، سيارات،
 * إكسسوارات وقطع غيار). تطبَّق عند الحفظ مع رسالة عربية واضحة، وتُقص القيم
 * القديمة عند القراءة حتى لا تظل بيانات ضخمة في التخزين.
 */
export const INVENTORY_TEXT_LIMITS = {
  name: { max: 200, label: 'اسم المنتج' },
  barcode: { max: 100, label: 'الباركود' },
  model: { max: 100, label: 'الموديل' },
  processor: { max: 100, label: 'المعالج' },
  color: { max: 50, label: 'اللون' },
  ram: { max: 50, label: 'الرام' },
  storage: { max: 50, label: 'التخزين' },
  brand: { max: 100, label: 'الشركة' },
  supplier: { max: 100, label: 'المورد' },
  source: { max: 100, label: 'المصدر' },
  category: { max: 100, label: 'التصنيف' },
  subcategory: { max: 100, label: 'التصنيف الفرعي' },
  boxNumber: { max: 50, label: 'رقم العلبة' },
  plateNumber: { max: 50, label: 'رقم اللوحة' },
  description: { max: 2000, label: 'الوصف' },
  notes: { max: 1000, label: 'الملاحظات' },
} as const;

export type InventoryTextField = keyof typeof INVENTORY_TEXT_LIMITS;

export type InventoryTextFields = Partial<Record<InventoryTextField, string | null | undefined>>;

export function inventoryTextError(fields: InventoryTextFields): string | null {
  for (const [field, rule] of Object.entries(INVENTORY_TEXT_LIMITS) as Array<[InventoryTextField, { max: number; label: string }]>) {
    const value = fields[field];
    if (typeof value === 'string' && value.trim().length > rule.max) {
      return `${rule.label} طويل جدًا — الحد الأقصى ${rule.max} حرف`;
    }
  }
  return null;
}

export function normalizeInventoryText<T extends InventoryTextFields>(fields: T): T {
  const result: InventoryTextFields = { ...fields };
  for (const [field, rule] of Object.entries(INVENTORY_TEXT_LIMITS) as Array<[InventoryTextField, { max: number; label: string }]>) {
    const value = result[field];
    if (typeof value === 'string' && value.length > rule.max) {
      result[field] = value.slice(0, rule.max);
    }
  }
  return result as T;
}
