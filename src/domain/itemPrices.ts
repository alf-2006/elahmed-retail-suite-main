// ============================================================
// Shared price guards for inventory items
// ------------------------------------------------------------
// A single typo (1e15) used to be saved as an item price, which then
// destroyed stock value, capital and profit reports. Every inventory data
// layer asserts these bounds before writing.
// ============================================================
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from './money';

export interface PriceLike {
  oldCostPrice?: number | null;
  newCostPrice?: number | null;
  costPrice?: number | null;
  salePrice?: number | null;
  sellingPrice?: number | null;
  price?: number | null;
  purchasePrice?: number | null;
  quantity?: number | null;
}

const PRICE_LABELS: Array<[keyof PriceLike, string]> = [
  ['oldCostPrice', 'سعر الشراء'],
  ['newCostPrice', 'سعر الشراء'],
  ['costPrice', 'سعر التكلفة'],
  ['salePrice', 'سعر البيع'],
  ['sellingPrice', 'سعر البيع'],
  ['price', 'السعر'],
  ['purchasePrice', 'سعر الشراء'],
];

/** Returns an Arabic message when a price is negative, NaN or above the limit. */
export function priceFieldError(value: number, label = 'السعر'): string | null {
  if (!Number.isFinite(value) || value < 0) {
    return `${label} غير صحيح — لازم يكون رقم موجب`;
  }
  if (value > MAX_MONEY_AMOUNT) {
    return `${label} لا يمكن أن يتجاوز ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م`;
  }
  return null;
}

/** Returns an Arabic message when an item quantity is invalid or absurdly large. */
export function itemQuantityError(value: number, label = 'الكمية'): string | null {
  if (!Number.isFinite(value) || value < 0) {
    return `${label} غير صحيحة — لازم تكون رقم موجب`;
  }
  if (!Number.isInteger(value)) {
    return `${label} لازم تكون عدد صحيح`;
  }
  if (value > MAX_ITEM_QUANTITY) {
    return `${label} لا يمكن أن تتجاوز ${MAX_ITEM_QUANTITY.toLocaleString('en-US')}`;
  }
  return null;
}

export function itemPricesError(item: PriceLike): string | null {
  if (typeof item.quantity === 'number') {
    const quantityError = itemQuantityError(item.quantity);
    if (quantityError) return quantityError;
  }
  for (const [field, label] of PRICE_LABELS) {
    const value = item[field];
    if (typeof value === 'number') {
      const error = priceFieldError(value, label);
      if (error) return error;
    }
  }
  return null;
}

export function assertItemPrices(item: PriceLike): void {
  const error = itemPricesError(item);
  if (error) throw new Error(error);
}
