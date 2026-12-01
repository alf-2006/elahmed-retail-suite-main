import { describe, it, expect } from 'vitest';
import {
  clampLineDiscount,
  clampInvoiceDiscount,
  maxInvoiceDiscountForCart,
  cartNetSubtotal,
} from './cartDiscount';
import type { CartItem, Product } from './types';

const product = (over: Partial<Product> = {}): Product => ({
  id: 'p1',
  name: 'منتج',
  sellingPrice: 100,
  costPrice: 60,
  quantity: 10,
  category: 'موبايلات',
  barcode: '',
  source: 'mobiles',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...over,
} as Product);

const item = (qty: number, lineDiscount = 0, over: Partial<Product> = {}): CartItem => ({
  product: product(over),
  qty,
  lineDiscount,
});

describe('cartDiscount', () => {
  it('يقيد خصم السطر بقيمة السطر بعد تقليل الكمية', () => {
    expect(clampLineDiscount(200, item(1))).toBe(100);
    expect(clampLineDiscount(200, item(2))).toBe(200);
    expect(clampLineDiscount(-5, item(1))).toBe(0);
    expect(clampLineDiscount(Number.NaN, item(1))).toBe(0);
  });

  it('يحسب صافي السلة بعد خصومات السطور', () => {
    expect(cartNetSubtotal([item(2, 50)])).toBe(150);
    expect(cartNetSubtotal([item(1, 500)])).toBe(0); // خصم قديم مسموم لا ينتج سالباً
  });

  it('سقف خصم الفاتورة = الصافي − التكلفة', () => {
    expect(maxInvoiceDiscountForCart([item(2)])).toBe(80); // 200 - 120
    expect(maxInvoiceDiscountForCart([])).toBe(0);
    expect(maxInvoiceDiscountForCart([item(1, 100)])).toBe(0);
  });

  it('يقيّد خصم الفاتورة داخل السقف', () => {
    expect(clampInvoiceDiscount(500, [item(2)])).toBe(80);
    expect(clampInvoiceDiscount(10, [item(2)])).toBe(10);
    expect(clampInvoiceDiscount(-10, [item(2)])).toBe(0);
  });
});
