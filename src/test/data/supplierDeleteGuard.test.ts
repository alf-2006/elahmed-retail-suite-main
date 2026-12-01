import { beforeEach, describe, expect, it } from 'vitest';
import {
  addSupplier,
  deleteSupplier,
  getSuppliers,
  updateSupplier,
} from '@/data/suppliersData';
import { STORAGE_KEYS } from '@/config';

const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEYS.SUPPLIERS) || '[]');

beforeEach(() => {
  localStorage.clear();
});

describe('supplier deletion safety', () => {
  it('refuses to delete a supplier that still owes money', () => {
    const supplier = addSupplier({ name: 'مورد مدين', balance: 1000 });
    expect(() => deleteSupplier(supplier.id)).toThrow(/مستحقة/);
    expect(getSuppliers().find((s) => s.id === supplier.id)?.balance).toBe(1000);
    expect(stored().filter((s: { isArchived?: boolean }) => s.isArchived)).toHaveLength(0);
  });

  it('soft-deletes a settled supplier and keeps its archived row on later saves', () => {
    const settled = addSupplier({ name: 'مورد مسوّى', balance: 0 });
    deleteSupplier(settled.id);
    expect(getSuppliers().find((s) => s.id === settled.id)).toBeUndefined();
    expect(stored().find((s: { id: string }) => s.id === settled.id)?.isArchived).toBe(true);

    // أي تعديل لاحق كان يمسح المؤرشف نهائياً من التخزين
    const other = addSupplier({ name: 'مورد آخر', balance: 0 });
    updateSupplier(other.id, { phone: '01000000000' });
    expect(stored().find((s: { id: string }) => s.id === settled.id)?.isArchived).toBe(true);
  });
});
