/**
 * Decides what pressing Enter in the POS search box should do.
 *
 * Previously any term that did not match a barcode silently added the first
 * product from the filtered list, so scanning an unknown or mis-typed barcode
 * put a random item (and its price) into the cart with no warning.
 */
export interface PosScanItem {
    id: string;
    name: string;
    barcode?: string | null;
    quantity: number;
}

export type PosEnterResult<T extends PosScanItem> =
    | { action: 'add'; product: T; via: 'barcode' | 'search' }
    | { action: 'out_of_stock'; product: T }
    | { action: 'ambiguous'; count: number }
    | { action: 'not_found' };

/**
 * مقارنة باركود بتتجاهل الأصفار البادئة: بعض الملفات المستوردة أو قواعد
 * البيانات القديمة بتخزّن "0012345" كرقم فيصبح "12345"، والباركود المطبوع
 * يفضل بالأصفار فالمسح ما بيلاقيش الصنف.
 */
export function barcodeDigitsKey(value: string | null | undefined): string {
    const digits = String(value ?? '').replace(/\D/g, '');
    if (!digits) return '';
    const trimmed = digits.replace(/^0+/, '');
    return trimmed || '0';
}

export function barcodeMatches(query: string, stored: string | null | undefined): boolean {
    const normalizedQuery = query.trim().toLowerCase();
    const normalizedStored = String(stored ?? '').trim().toLowerCase();
    if (!normalizedQuery) return false;
    if (normalizedStored === normalizedQuery) return true;
    // المقارنة الرقمية فقط لو الباركود الممسوح أرقام؛ ما نخلطش GX-M-1234 مع 1234.
    if (!/^\d+$/.test(normalizedQuery)) return false;
    const queryKey = barcodeDigitsKey(normalizedQuery);
    return queryKey !== '' && queryKey === barcodeDigitsKey(normalizedStored);
}

export function resolvePosEnter<T extends PosScanItem>(
    term: string,
    allProducts: T[],
    visibleProducts: T[],
): PosEnterResult<T> {
    const query = term.trim().toLowerCase();
    if (!query) return { action: 'not_found' };

    // Duplicate barcodes exist in imported/legacy data (the same phone added
    // twice, or a used unit next to a new one). Prefer an in-stock row so a scan
    // never reports «out of stock» while an identical item is available.
    const barcodeHits = allProducts.filter((p) => barcodeMatches(query, p.barcode));
    if (barcodeHits.length > 0) {
        const inStock = barcodeHits.find((p) => p.quantity > 0);
        if (inStock) return { action: 'add', product: inStock, via: 'barcode' };
        return { action: 'out_of_stock', product: barcodeHits[0] };
    }

    const candidates = visibleProducts.filter(
        (p) => p.quantity > 0 && (p.name.toLowerCase().includes(query) || (p.barcode ?? '').toLowerCase().includes(query)),
    );
    if (candidates.length === 0) return { action: 'not_found' };
    if (candidates.length === 1) return { action: 'add', product: candidates[0], via: 'search' };
    return { action: 'ambiguous', count: candidates.length };
}
