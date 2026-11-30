import { describe, expect, it } from 'vitest';
import {
  PURCHASE_TEXT_LIMITS,
  normalizePurchaseHeaderText,
  normalizePurchaseItemText,
  purchaseInvoiceTextError,
} from '@/domain/purchaseInvoiceText';

describe('purchaseInvoiceTextError', () => {
  it('يقبل نصوص عادية', () => {
    expect(purchaseInvoiceTextError(
      { supplierName: 'شركة النور', notes: 'ملاحظة' },
      [{ productName: 'شاشة', category: 'قطع', notes: 'جيد' }],
    )).toBeNull();
  });

  it('يرفض اسم منتج 3009 حرف وملاحظات فاتورة 5000 حرف', () => {
    expect(purchaseInvoiceTextError({ supplierName: 'مورد', notes: '' }, [{ productName: 'X'.repeat(3009) }]))
      .toContain('اسم المنتج طويل');
    expect(purchaseInvoiceTextError({ supplierName: 'مورد', notes: 'X'.repeat(5000) }, [{ productName: 'شاشة' }]))
      .toContain('ملاحظات الفاتورة');
  });

  it('يقبل الحد الأقصى بالضبط ويرفض ما بعده', () => {
    const maxItem = { productName: 'X'.repeat(PURCHASE_TEXT_LIMITS.productName) };
    expect(purchaseInvoiceTextError({ supplierName: 'م' }, [maxItem])).toBeNull();
    expect(purchaseInvoiceTextError({ supplierName: 'م' }, [{ productName: 'X'.repeat(PURCHASE_TEXT_LIMITS.productName + 1) }]))
      .not.toBeNull();
  });

  it('يقصر القيم القديمة عند القراءة', () => {
    expect(normalizePurchaseItemText({ productName: 'X'.repeat(3000) }).productName)
      .toHaveLength(PURCHASE_TEXT_LIMITS.productName);
    expect(normalizePurchaseHeaderText({ supplierName: 'S', notes: 'X'.repeat(5000) }).notes)
      .toHaveLength(PURCHASE_TEXT_LIMITS.invoiceNotes);
  });
});
