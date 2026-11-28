// ============================================================
// ELAHMED RETAIL OS — Inventory quantity helpers
// ------------------------------------------------------------
// Dashboards used `item.quantity || 1`, which silently turned every
// out-of-stock item (quantity 0) into one unit: stock totals and the
// inventory value were inflated, and the low-stock alert reported
// "1 وحدة" for products that were actually sold out.
// ============================================================

export interface QuantityLike {
  quantity?: number | null;
}

/** Real stock quantity of an item (0 when missing or invalid). */
export function stockQty(item: QuantityLike): number {
  const value = Number(item.quantity ?? 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Sum of stock quantities across a list. */
export function totalStockQty(items: QuantityLike[]): number {
  return items.reduce((sum, item) => sum + stockQty(item), 0);
}

/** Inventory value: quantity × unit cost (missing cost counts as 0). */
export function inventoryValue<T extends QuantityLike>(
  items: T[],
  costOf: (item: T) => number,
): number {
  return items.reduce((sum, item) => sum + stockQty(item) * (Number(costOf(item)) || 0), 0);
}
