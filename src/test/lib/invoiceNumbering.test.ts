import { describe, expect, it } from 'vitest';
import { invoiceNumberingError } from '@/lib/invoiceNumbering';

describe('invoiceNumberingError — تحقق مرئي لإعدادات ترقيم الفواتير', () => {
  it('يقبل القيم الصالحة', () => {
    expect(invoiceNumberingError({ prefix: 'SAL-', padding: 6 })).toBeNull();
  });
  it('يرفض بادئة فاضية بدل تصحيحها بصمت', () => {
    expect(invoiceNumberingError({ prefix: '  ', padding: 6 })).toBe('البادئة مطلوبة');
  });
  it('يرفض بادئة عربية', () => {
    expect(invoiceNumberingError({ prefix: 'فاتورة-', padding: 4 })).toContain('إنجليزية');
  });
  it('يرفض padding خارج 1..10', () => {
    expect(invoiceNumberingError({ prefix: 'SAL-', padding: 0 })).toContain('1 إلى 10');
    expect(invoiceNumberingError({ prefix: 'SAL-', padding: 11 })).toContain('1 إلى 10');
    expect(invoiceNumberingError({ prefix: 'SAL-', padding: 2.5 })).toContain('1 إلى 10');
  });
});
