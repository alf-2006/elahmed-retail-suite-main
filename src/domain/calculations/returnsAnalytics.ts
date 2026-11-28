// ============================================================
// ELAHMED RETAIL OS — Returns impact on revenue & profit
// A refund reduces the money taken and (unless the item is resold at the
// same price) the profit of the sale it came from. Reports must subtract it,
// otherwise the shop looks richer than it is after a return.
// ============================================================
import type { ReturnRecord, Sale } from '@/domain/types';

export interface ReturnsImpact {
  /** عدد المرتجعات. */
  count: number;
  /** إجمالي المبلغ المسترد للعميل. */
  refund: number;
  /** تكلفة البضاعة المرتجعة (تعود للمخزون). */
  refundedCost: number;
  /** الربح الذي كان مسجلًا على البضاعة المرتجعة. */
  refundedProfit: number;
}

export const EMPTY_RETURNS_IMPACT: ReturnsImpact = {
  count: 0,
  refund: 0,
  refundedCost: 0,
  refundedProfit: 0,
};

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * يحسب أثر المرتجعات على إيراد وربح فترة معينة.
 * تكلفة القطعة المرتجعة تُقرأ من بند الفاتورة الأصلية (أو متوسط الفاتورة لو لم يوجد).
 */
export function summarizeReturns(returns: ReturnRecord[], sales: Sale[]): ReturnsImpact {
  if (!Array.isArray(returns) || returns.length === 0) return { ...EMPTY_RETURNS_IMPACT };
  const salesById = new Map<string, Sale>();
  const salesByInvoice = new Map<string, Sale>();
  for (const sale of Array.isArray(sales) ? sales : []) {
    if (!sale) continue;
    if (sale.id) salesById.set(sale.id, sale);
    if (sale.invoiceNumber) salesByInvoice.set(sale.invoiceNumber, sale);
  }

  let refund = 0;
  let refundedCost = 0;
  let counted = 0;

  for (const record of returns) {
    if (!record) continue;
    const sale = salesById.get(record.originalSaleId) ?? salesByInvoice.get(record.originalInvoiceNumber);
    // فاتورة ملغاة/محذوفة لا تُحتسب مبيعاتها أصلًا، فلا نخصم مرتجعها مرة أخرى
    if (sale && (sale.voidedAt || sale.status === 'deleted')) continue;
    counted += 1;
    let recordRefund = toNumber(record.totalRefund);
    let recordCost = 0;
    const items = Array.isArray(record.items) ? record.items : [];
    for (const item of items) {
      const qty = toNumber(item.qty);
      if (qty <= 0) continue;
      const saleItem = sale?.items?.find((line) => line.productId === item.productId);
      const unitCost = toNumber(saleItem?.cost);
      recordCost += unitCost * qty;
      // لو لم يُسجَّل إجمالي الاسترداد نحسبه من البنود
      if (recordRefund <= 0) recordRefund += toNumber(item.price) * qty;
    }
    refund += recordRefund;
    refundedCost += Math.min(recordCost, recordRefund);
  }

  return {
    count: counted,
    refund: Math.round(refund * 100) / 100,
    refundedCost: Math.round(refundedCost * 100) / 100,
    refundedProfit: Math.round((refund - refundedCost) * 100) / 100,
  };
}
