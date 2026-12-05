type ImportIdentityFields = {
  barcode?: unknown;
  serialNumber?: unknown;
  name?: unknown;
  model?: unknown;
  category?: unknown;
  supplier?: unknown;
  salePrice?: unknown;
  newCostPrice?: unknown;
};

function normalize(value: unknown): string {
  return String(value ?? '').trim().toLocaleLowerCase();
}

/**
 * Returns a stable identity for spreadsheet re-imports.
 * Serial/IMEI and barcode are authoritative; rows without either use a
 * deterministic content fingerprint and are treated as duplicates on conflict.
 */
export function inventoryImportIdentity(item: ImportIdentityFields): string {
  const serialNumber = normalize(item.serialNumber).replace(/\s+/g, '');
  if (serialNumber) return `serial:${serialNumber}`;

  const barcode = normalize(item.barcode).replace(/\s+/g, '');
  if (barcode) return `barcode:${barcode}`;

  return `fingerprint:${[
    item.name,
    item.model,
    item.category,
    item.supplier,
    item.salePrice,
    item.newCostPrice,
  ].map(normalize).join('|')}`;
}

export function createInventoryImportDeduper<T extends ImportIdentityFields>(existing: readonly T[]) {
  const identities = new Set(existing.map(inventoryImportIdentity));

  return {
    isDuplicate(item: ImportIdentityFields): boolean {
      const identity = inventoryImportIdentity(item);
      if (identities.has(identity)) return true;
      identities.add(identity);
      return false;
    },
  };
}
