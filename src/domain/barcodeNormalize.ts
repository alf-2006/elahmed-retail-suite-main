/**
 * Barcode hygiene for legacy rows.
 *
 * Older imports stored the product UUID as its barcode, some generators
 * produced double dashes ("MOB--MX0...") and a few items were duplicated with
 * the very same code, so a scan could open the wrong product. These helpers
 * keep barcodes short, readable, stable (derived from the item id) and unique.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface BarcodeCandidate {
  id: string;
  name?: string | null;
  barcode?: string | null;
}

/** True when the stored barcode is just the row's UUID / id (unusable label). */
export function isLegacyIdBarcode(barcode: string | null | undefined, id: string, name?: string | null): boolean {
  if (!barcode) return true;
  const value = barcode.trim();
  if (!value) return true;
  if (value === id) return true;
  // Some imports copied the product name into the barcode column.
  if (name && value === name.trim()) return true;
  // A code with spaces (usually an Arabic product name) cannot be scanned.
  if (/\s/.test(value)) return true;
  if (UUID_RE.test(value)) return true;
  // Some imports dropped the dashes from the UUID.
  const compactId = id.replace(/-/g, '').toLowerCase();
  return compactId.length >= 16 && value.replace(/-/g, '').toLowerCase() === compactId;
}

/** Collapse repeated dashes ("MOB--123" → "MOB-123"). */
export function cleanBarcode(barcode: string): string {
  return barcode.trim().replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '');
}

function hash36(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(-7);
}

/** Deterministic replacement code for an item that has no usable barcode. */
export function buildItemBarcode(prefix: string, id: string, salt = 0): string {
  const cleanPrefix = prefix.replace(/-+$/g, '').toUpperCase() || 'GX';
  return `${cleanPrefix}-${hash36(`${id}#${salt}`)}`;
}

/**
 * Returns the barcode that should be stored for `item`, or null when the
 * current one is already fine. `taken` is the set of codes already assigned;
 * the function adds the returned code to it.
 */
export function resolveStoredBarcode(
  item: BarcodeCandidate,
  prefix: string,
  taken: Set<string>,
): string | null {
  const current = item.barcode ? cleanBarcode(item.barcode) : '';
  if (current && !isLegacyIdBarcode(current, item.id, item.name) && !taken.has(current.toUpperCase())) {
    taken.add(current.toUpperCase());
    return current !== item.barcode ? current : null;
  }

  for (let salt = 0; salt < 50; salt += 1) {
    const candidate = buildItemBarcode(prefix, item.id, salt);
    if (!taken.has(candidate.toUpperCase())) {
      taken.add(candidate.toUpperCase());
      return candidate;
    }
  }
  return null;
}
