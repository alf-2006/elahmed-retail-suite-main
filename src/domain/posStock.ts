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
