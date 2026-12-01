// ============================================================
// cartDiscount — قواعد تقييد الخصومات في سلة نقطة البيع
//
// المشكلة الأصلية:
//   - خصم السطر كان يُقيَّد لحظة إدخاله فقط، فلو قلّل الكاشير الكمية
//     بعدها يبقى الخصم أكبر من قيمة السطر → calcLineTotal يرمي استثناء
//     أثناء render الصفحة → انهيار نقطة البيع مع بقاء السلة المحفوظة.
//   - خصم الفاتورة (اليدوي أو أزرار 5/10/15% أو F7/F8) لم يكن يُعاد
//     تقييده عند تغيير السلة، فيمكن تسجيل بيع بأقل من التكلفة أو بصفر.
// ============================================================
import type { CartItem } from './types';

/** أقصى خصم مسموح لسطر واحد = قيمة السطر قبل الخصم. */
export function maxLineDiscount(item: Pick<CartItem, 'product' | 'qty'>): number {
  const price = Number(item.product.sellingPrice) || 0;
  const qty = Math.max(0, Number(item.qty) || 0);
  return Math.max(0, price * qty);
}

/** يقيّد خصم السطر داخل [0, قيمة السطر]. */
export function clampLineDiscount(
  discount: number,
  item: Pick<CartItem, 'product' | 'qty'>
): number {
  const value = Number.isFinite(discount) ? discount : 0;
  return Math.min(Math.max(0, value), maxLineDiscount(item));
}

/** صافي السلة بعد خصومات السطور (قبل خصم الفاتورة). */
export function cartNetSubtotal(cart: CartItem[]): number {
  return cart.reduce((sum, item) => {
    const gross = (Number(item.product.sellingPrice) || 0) * (Number(item.qty) || 0);
    return sum + gross - clampLineDiscount(item.lineDiscount || 0, item);
  }, 0);
}

/** تكلفة السلة الحالية. */
export function cartTotalCost(cart: CartItem[]): number {
  return cart.reduce(
    (sum, item) => sum + (Number(item.product.costPrice) || 0) * (Number(item.qty) || 0),
    0
  );
}

/**
 * أقصى خصم فاتورة يضمن عدم البيع بأقل من التكلفة.
 * (مطابق لسقف نقطة البيع الحالي: صافي المجموع − التكلفة)
 */
export function maxInvoiceDiscountForCart(cart: CartItem[]): number {
  return Math.max(0, cartNetSubtotal(cart) - cartTotalCost(cart));
}

/** يقيّد خصم الفاتورة داخل [0, السقف المسموح]. */
export function clampInvoiceDiscount(discount: number, cart: CartItem[]): number {
  const value = Number.isFinite(discount) ? discount : 0;
  return Math.min(Math.max(0, value), maxInvoiceDiscountForCart(cart));
}
