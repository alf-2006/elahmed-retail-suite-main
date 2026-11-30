import { describe, expect, it } from 'vitest';
import { inventoryTextError, normalizeInventoryText, INVENTORY_TEXT_LIMITS } from '@/domain/inventoryText';

describe('inventoryText', () => {
  it('accepts normal values', () => {
    expect(inventoryTextError({ name: 'لابتوب Lenovo', notes: 'ملاحظة' })).toBeNull();
  });

  it('rejects a very long product name', () => {
    const error = inventoryTextError({ name: 'X'.repeat(INVENTORY_TEXT_LIMITS.name.max + 1) });
    expect(error).toContain('اسم المنتج');
    expect(error).toContain(String(INVENTORY_TEXT_LIMITS.name.max));
  });

  it('rejects long description and notes', () => {
    expect(inventoryTextError({ description: 'X'.repeat(2001) })).toContain('الوصف');
    expect(inventoryTextError({ notes: 'X'.repeat(1001) })).toContain('الملاحظات');
  });

  it('truncates legacy oversized values', () => {
    const result = normalizeInventoryText({ name: 'X'.repeat(3000), notes: 'Y'.repeat(5000), barcode: 'A' });
    expect(result.name).toHaveLength(INVENTORY_TEXT_LIMITS.name.max);
    expect(result.notes).toHaveLength(INVENTORY_TEXT_LIMITS.notes.max);
    expect(result.barcode).toBe('A');
  });
});
