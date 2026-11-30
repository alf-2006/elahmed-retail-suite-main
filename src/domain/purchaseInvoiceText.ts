/**
 * حدود نصوص فاتورة الشراء — تُستخدم في الواجهة قبل الحفظ وفي طبقة البيانات عند القراءة
 * حتى لا تدخل قيم ضخمة أو نصوص مفتوحة إلى قاعدة البيانات.
 */
export const PURCHASE_TEXT_LIMITS = {
  supplierName: 100,
  productName: 200,
  category: 100,
  itemNotes: 500,
  invoiceNotes: 1000,
} as const;

export interface PurchaseItemTextInput {
  productName?: string;
  category?: string;
  notes?: string;
}

export interface PurchaseInvoiceHeaderInput {
  supplierName?: string;
  notes?: string;
}

const cap = (value: string | undefined, max: number) => (value ? value.slice(0, max) : value);

/** رسالة خطأ عربية أو null لو النصوص سليمة. */
export function purchaseInvoiceTextError(
  header: PurchaseInvoiceHeaderInput,
  items: PurchaseItemTextInput[],
): string | null {
  const supplierName = (header.supplierName ?? '').trim();
  if (supplierName.length > PURCHASE_TEXT_LIMITS.supplierName) {
    return `اسم المورد طويل جدًا — الحد الأقصى ${PURCHASE_TEXT_LIMITS.supplierName} حرف`;
  }
  if ((header.notes ?? '').length > PURCHASE_TEXT_LIMITS.invoiceNotes) {
    return `ملاحظات الفاتورة طويلة جدًا — الحد الأقصى ${PURCHASE_TEXT_LIMITS.invoiceNotes} حرف`;
  }

  for (const item of items) {
    const label = (item.productName ?? '').trim().slice(0, 30) || 'بدون اسم';
    if ((item.productName ?? '').trim().length > PURCHASE_TEXT_LIMITS.productName) {
      return `اسم المنتج طويل جدًا في البند "${label}" — الحد الأقصى ${PURCHASE_TEXT_LIMITS.productName} حرف`;
    }
    if ((item.category ?? '').length > PURCHASE_TEXT_LIMITS.category) {
      return `الفئة طويلة جدًا في البند "${label}" — الحد الأقصى ${PURCHASE_TEXT_LIMITS.category} حرف`;
    }
    if ((item.notes ?? '').length > PURCHASE_TEXT_LIMITS.itemNotes) {
      return `ملاحظات البند طويلة جدًا في البند "${label}" — الحد الأقصى ${PURCHASE_TEXT_LIMITS.itemNotes} حرف`;
    }
  }

  return null;
}

/** تقليص النصوص القديمة المحفوظة قبل إرجاعها للواجهة. */
export function normalizePurchaseHeaderText<T extends PurchaseInvoiceHeaderInput>(header: T): T {
  return {
    ...header,
    supplierName: cap(header.supplierName, PURCHASE_TEXT_LIMITS.supplierName),
    notes: cap(header.notes, PURCHASE_TEXT_LIMITS.invoiceNotes),
  };
}

export function normalizePurchaseItemText<T extends PurchaseItemTextInput>(item: T): T {
  return {
    ...item,
    productName: cap(item.productName, PURCHASE_TEXT_LIMITS.productName),
    category: cap(item.category, PURCHASE_TEXT_LIMITS.category),
    notes: cap(item.notes, PURCHASE_TEXT_LIMITS.itemNotes),
  };
}
