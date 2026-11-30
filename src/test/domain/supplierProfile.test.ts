import { describe, expect, it } from 'vitest';
import { SUPPLIER_TEXT_LIMITS, normalizeSupplierText, supplierTextError } from '@/domain/supplierProfile';

describe('supplierTextError', () => {
  it('يقبل بيانات عادية', () => {
    expect(supplierTextError({ name: 'شركة النور', address: 'القاهرة', notes: 'ملاحظة' })).toBeNull();
  });

  it('يرفض اسم 3000 حرف', () => {
    expect(supplierTextError({ name: 'X'.repeat(3000) })).toContain('اسم المورد طويل');
  });

  it('يرفض عنوان 3000 حرف وملاحظات 5000 حرف', () => {
    expect(supplierTextError({ name: 'مورد', address: 'X'.repeat(3000) })).toContain('عنوان المورد');
    expect(supplierTextError({ name: 'مورد', notes: 'X'.repeat(5000) })).toContain('ملاحظات المورد');
  });

  it('يقبل الحد الأقصى ويرفض ما بعده', () => {
    expect(supplierTextError({ name: 'X'.repeat(SUPPLIER_TEXT_LIMITS.name) })).toBeNull();
    expect(supplierTextError({ name: 'X'.repeat(SUPPLIER_TEXT_LIMITS.name + 1) })).not.toBeNull();
  });

  it('يقصر القيم القديمة عند القراءة', () => {
    const normalized = normalizeSupplierText({ name: 'X'.repeat(3000), notes: 'X'.repeat(5000) });
    expect(normalized.name).toHaveLength(SUPPLIER_TEXT_LIMITS.name);
    expect(normalized.notes).toHaveLength(SUPPLIER_TEXT_LIMITS.notes);
  });
});
