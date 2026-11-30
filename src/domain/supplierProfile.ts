/** حدود نصوص بيانات المورد — تُطبَّق في النموذج وفي طبقة البيانات. */
export const SUPPLIER_TEXT_LIMITS = {
  name: 80,
  address: 200,
  notes: 500,
} as const;

export interface SupplierTextInput {
  name?: string;
  address?: string;
  notes?: string;
}

/** رسالة خطأ عربية أو null لو النصوص سليمة. */
export function supplierTextError(supplier: SupplierTextInput): string | null {
  const name = (supplier.name ?? '').trim();
  if (name.length > SUPPLIER_TEXT_LIMITS.name) {
    return `اسم المورد طويل جدًا — الحد الأقصى ${SUPPLIER_TEXT_LIMITS.name} حرف`;
  }
  if ((supplier.address ?? '').trim().length > SUPPLIER_TEXT_LIMITS.address) {
    return `عنوان المورد طويل جدًا — الحد الأقصى ${SUPPLIER_TEXT_LIMITS.address} حرف`;
  }
  if ((supplier.notes ?? '').length > SUPPLIER_TEXT_LIMITS.notes) {
    return `ملاحظات المورد طويلة جدًا — الحد الأقصى ${SUPPLIER_TEXT_LIMITS.notes} حرف`;
  }
  return null;
}

/** تقليص القيم القديمة المحفوظة قبل إرجاعها للواجهة. */
export function normalizeSupplierText<T extends SupplierTextInput>(supplier: T): T {
  return {
    ...supplier,
    name: supplier.name ? supplier.name.slice(0, SUPPLIER_TEXT_LIMITS.name) : supplier.name,
    address: supplier.address ? supplier.address.slice(0, SUPPLIER_TEXT_LIMITS.address) : supplier.address,
    notes: supplier.notes ? supplier.notes.slice(0, SUPPLIER_TEXT_LIMITS.notes) : supplier.notes,
  };
}
