import { describe, expect, it } from 'vitest';
import { isInventoryImportRequest } from '@/domain/inventoryRoute';

describe('legacy inventory import deep-link', () => {
  it('recognizes the explicit CSV importer request', () => {
    expect(isInventoryImportRequest('?import=csv')).toBe(true);
    expect(isInventoryImportRequest('?import=csv&view=table')).toBe(true);
  });

  it('does not open the importer for ordinary inventory navigation', () => {
    expect(isInventoryImportRequest('')).toBe(false);
    expect(isInventoryImportRequest('?import=xlsx')).toBe(false);
    expect(isInventoryImportRequest('?search=phone')).toBe(false);
  });
});
