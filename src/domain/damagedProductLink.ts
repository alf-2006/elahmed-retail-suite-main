// ============================================================
// Damaged item → inventory linking
// ============================================================
export interface LinkableProduct {
    id: string;
    name: string;
    barcode?: string | null;
}

function normalizeKey(value: string | null | undefined): string {
    return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * لو الكاشير كتب اسم المنتج يدويًا بدل ما يختاره من المخزون، السجل القديم كان
 * يتحفظ بدون productId فمافيش خصم من المخزون — والمخزون يفضل أعلى من الحقيقة.
 * هنا نربط السجل تلقائيًا لو الاسم أو الباركود مطابق لصنف واحد بالظبط.
 */
export function resolveDamagedProductId(
    name: string | null | undefined,
    products: readonly LinkableProduct[],
    barcode?: string | null,
): string | undefined {
    const code = normalizeKey(barcode);
    if (code) {
        const byBarcode = products.filter((p) => normalizeKey(p.barcode) === code);
        if (byBarcode.length === 1) return byBarcode[0].id;
    }
    const key = normalizeKey(name);
    if (!key) return undefined;
    const matches = products.filter((p) => normalizeKey(p.name) === key);
    return matches.length === 1 ? matches[0].id : undefined;
}
