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

export function resolvePosEnter<T extends PosScanItem>(
    term: string,
    allProducts: T[],
    visibleProducts: T[],
): PosEnterResult<T> {
    const query = term.trim().toLowerCase();
    if (!query) return { action: 'not_found' };

    const barcodeMatch = allProducts.find((p) => (p.barcode ?? '').trim().toLowerCase() === query);
    if (barcodeMatch) {
        return barcodeMatch.quantity > 0
            ? { action: 'add', product: barcodeMatch, via: 'barcode' }
            : { action: 'out_of_stock', product: barcodeMatch };
    }

    const candidates = visibleProducts.filter(
        (p) => p.quantity > 0 && (p.name.toLowerCase().includes(query) || (p.barcode ?? '').toLowerCase().includes(query)),
    );
    if (candidates.length === 0) return { action: 'not_found' };
    if (candidates.length === 1) return { action: 'add', product: candidates[0], via: 'search' };
    return { action: 'ambiguous', count: candidates.length };
}
