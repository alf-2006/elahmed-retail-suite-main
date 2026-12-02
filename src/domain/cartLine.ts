import type { CartItem, CartLine, Product } from './types';

/** Add identity, never coalesce historical price/discount snapshots. */
export function identifyCartLines(items: CartItem[]): CartLine[] {
  const reserved = new Set(items.map(item => item.lineId).filter(Boolean));
  const seen = new Set<string>();
  return items.map(item => {
    let lineId = item.lineId;
    if (typeof lineId !== 'string' || !lineId.trim() || seen.has(lineId)) {
      do { lineId = `cart-line-${crypto.randomUUID()}`; } while (reserved.has(lineId));
      reserved.add(lineId);
    }
    seen.add(lineId);
    return { ...item, lineId };
  });
}

/** Live quantity/timestamp changes do not reprice an existing scan line. */
export function sameScanSnapshot(left: Product, right: Product): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)] as Array<keyof Product>);
  return [...keys].every(key => key === 'quantity' || key === 'updatedAt' || left[key] === right[key]);
}
