// ============================================================
// ELAHMED RETAIL OS — POS stock guard
// ------------------------------------------------------------
// The POS used to hard-block out-of-stock products no matter what
// the "منع البيع بدون مخزون" setting said, and without telling the
// cashier why. This predicate keeps the rule in one testable place.
// ============================================================

/** True when the product must not be added to the cart. */
export function isProductBlocked(quantity: number, blockSaleWithoutStock: boolean): boolean {
  return quantity <= 0 && blockSaleWithoutStock;
}

/**
 * Upper limit for a cart line:
 * - stock available → the stock quantity,
 * - no stock and the guard is on → 0 (cannot be sold),
 * - no stock and the guard is off → Infinity (sell freely).
 */
export function maxSellableQty(quantity: number, blockSaleWithoutStock: boolean): number {
  const stock = Math.max(0, Number(quantity) || 0);
  if (stock > 0) return stock;
  return blockSaleWithoutStock ? 0 : Infinity;
}
