// ============================================================
// Barcode Cleanup — gives every inventory row a usable barcode
// ------------------------------------------------------------
//  • Legacy rows stored the UUID as the barcode (unreadable labels).
//  • Some generators produced double dashes ("MOB--MX0...").
//  • Duplicated rows shared one code, so scanning picked the wrong item.
// The migration rewrites only the `barcode` field, keeps codes stable
// (derived from the row id) and runs once per browser profile.
// ============================================================
import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { resolveStoredBarcode } from '@/domain/barcodeNormalize';

const DONE_KEY = 'gx_migration_barcodes_done';

interface BarcodeRow {
  id?: string;
  name?: string | null;
  barcode?: string | null;
  [key: string]: unknown;
}

/** Prefix used when an item needs a brand-new code. */
const SOURCE_PREFIXES: Array<[string, string]> = [
  [STORAGE_KEYS.PRODUCTS, 'PRD'],
  [STORAGE_KEYS.MOBILES, 'MOB'],
  [STORAGE_KEYS.MOBILE_ACCESSORIES, 'MACC'],
  [STORAGE_KEYS.MOBILE_SPARE_PARTS, 'MSP'],
  [STORAGE_KEYS.COMPUTERS, 'CMP'],
  [STORAGE_KEYS.COMPUTER_ACCESSORIES, 'CACC'],
  [STORAGE_KEYS.COMPUTER_SPARE_PARTS, 'CSP'],
  [STORAGE_KEYS.DEVICES, 'DEV'],
  [STORAGE_KEYS.DEVICE_ACCESSORIES, 'DACC'],
  [STORAGE_KEYS.DEVICE_SPARE_PARTS, 'DSP'],
  [STORAGE_KEYS.CARS, 'CAR'],
  [STORAGE_KEYS.CAR_SPARE_PARTS, 'CRS'],
  [STORAGE_KEYS.CAR_OILS, 'OIL'],
];

export function migrateBarcodes(force = false): number {
  try {
    if (!force && localStorage.getItem(DONE_KEY) === '1') return 0;
  } catch {
    return 0;
  }

  const taken = new Set<string>();
  let changed = 0;

  for (const [key, prefix] of SOURCE_PREFIXES) {
    const rows = getStorageItem<BarcodeRow[]>(key, []);
    if (!Array.isArray(rows) || rows.length === 0) continue;

    let touched = false;
    const next = rows.map((row) => {
      if (!row || typeof row !== 'object' || !row.id) return row;
      const resolved = resolveStoredBarcode({ id: String(row.id), name: row.name, barcode: row.barcode }, prefix, taken);
      if (resolved === null) return row;
      touched = true;
      changed += 1;
      return { ...row, barcode: resolved };
    });

    if (touched) {
      try {
        setStorageItem(key, next);
      } catch (error) {
        console.error('[barcodeCleanup] failed to save', key, error);
      }
    }
  }

  try {
    localStorage.setItem(DONE_KEY, '1');
  } catch {
    // storage full — the migration will simply run again next boot
  }
  return changed;
}
