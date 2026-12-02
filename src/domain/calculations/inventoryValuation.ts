import { fromCents, toCents } from './money';

interface CostBatch { productId: string; remainingQty: number; costPrice: number }

/** Monetary value of on-hand quantity, not the displayed (rounded) unit average.
 * With complete batch coverage the result is the exact sum of remaining costs.
 * When quantities differ, retain the existing weighted-average policy applied to
 * actual stock; this reporting function never changes stock or batch records. */
export function makeInventoryValuer(batches: readonly CostBatch[]) {
  const byProduct = new Map<string, { qty: number; cents: number }>();
  for (const batch of batches) {
    if (!(batch.remainingQty > 0)) continue;
    const sum = byProduct.get(batch.productId) ?? { qty: 0, cents: 0 };
    sum.qty += batch.remainingQty;
    sum.cents += toCents(batch.costPrice) * batch.remainingQty;
    byProduct.set(batch.productId, sum);
  }
  return (id: string, onHand: number, fallbackCost: number): number => {
    if (!(onHand > 0) || !Number.isFinite(onHand)) return 0;
    const balance = byProduct.get(id);
    if (!balance) return fromCents(Math.round(toCents(fallbackCost || 0) * onHand));
    if (balance.qty === onHand) return fromCents(balance.cents);
    return fromCents(Math.round((balance.cents / balance.qty) * onHand));
  };
}
