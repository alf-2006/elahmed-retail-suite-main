// ============================================================
// Mobile unit barcode resolution
// ============================================================
// شاشة إضافة الموبايل تسمح بكتابة "الباركود" على مستوى المنتج وأيضًا باركود
// لكل وحدة. قبل هذا الإصلاح كان الباركود المكتوب على مستوى المنتج يُهمَل
// دائمًا عند الإضافة (كان يتم توليد باركود عشوائي لكل وحدة) بخلاف شاشة
// التعديل التي تحترمه، فلا يستطيع المستخدم البحث بالباركود الذي طبعه بنفسه.

export interface UnitBarcodeSource {
  barcode: string;
}

/**
 * يحدد الباركود النهائي لكل وحدة:
 * 1) باركود الوحدة إن كُتب.
 * 2) باركود المنتج إن كانت هناك وحدة واحدة فقط (لأن الباركود يجب أن يبقى فريدًا).
 * 3) باركود مولَّد تلقائيًا.
 */
export function resolveUnitBarcodes(
  units: UnitBarcodeSource[],
  baseBarcode: string,
  generate: () => string,
): string[] {
  const base = baseBarcode.trim();
  return units.map((unit) => {
    const own = unit.barcode.trim();
    if (own) return own;
    if (units.length === 1 && base) return base;
    return generate();
  });
}

/** أول باركود متكرر داخل نفس العملية، أو null إن كانت كلها فريدة. */
export function firstDuplicateBarcode(barcodes: string[]): string | null {
  const seen = new Set<string>();
  for (const barcode of barcodes) {
    const value = barcode.trim();
    if (!value) continue;
    if (seen.has(value)) return value;
    seen.add(value);
  }
  return null;
}
