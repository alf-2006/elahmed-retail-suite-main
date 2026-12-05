import { describe, expect, it } from 'vitest';
import { createInventoryImportDeduper, inventoryImportIdentity } from '@/domain/inventoryImport';

describe('inventory import idempotency', () => {
  it('keeps four existing product identities and rejects the same file on re-import', () => {
    const existing = [
      { id: 'm-1', serialNumber: 'IMEI-001', name: 'A' },
      { id: 'm-2', barcode: 'BAR-002', name: 'B' },
      { id: 'm-3', name: 'C', model: 'M3', category: 'mobile', supplier: 'S', salePrice: 300, newCostPrice: 200 },
      { id: 'm-4', name: 'D', model: 'M4', category: 'mobile', supplier: 'S', salePrice: 400, newCostPrice: 250 },
    ];
    const imported = existing.map(({ id: _id, ...row }) => row);
    const deduper = createInventoryImportDeduper(existing);

    expect(imported.filter((row) => !deduper.isDuplicate(row))).toHaveLength(0);
    expect(existing.map(inventoryImportIdentity)).toEqual([
      'serial:imei-001',
      'barcode:bar-002',
      'fingerprint:c|m3|mobile|s|300|200',
      'fingerprint:d|m4|mobile|s|400|250',
    ]);
    expect(existing.map((row) => row.id)).toEqual(['m-1', 'm-2', 'm-3', 'm-4']);
  });

  it('rejects repeated rows in one import and does not invent a random barcode', () => {
    const deduper = createInventoryImportDeduper([]);
    const row = { name: 'Device', model: 'X', category: 'screen', supplier: 'S', salePrice: 100, newCostPrice: 70 };

    expect(deduper.isDuplicate(row)).toBe(false);
    expect(deduper.isDuplicate({ ...row })).toBe(true);
    expect(inventoryImportIdentity(row)).not.toContain('random');
  });
});
