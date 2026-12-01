// ============================================================
// ELAHMED RETAIL OS — Discount Domain Logic
// Role-based discount limits and validation
// ============================================================

import { DiscountRule, UserRole } from './types';

const DISCOUNT_RULES: DiscountRule[] = [
  { role: 'super_admin', maxLinePct: 100, maxInvoicePct: 100 },
  { role: 'owner', maxLinePct: 100, maxInvoicePct: 100 },
  { role: 'admin', maxLinePct: 30, maxInvoicePct: 20 },
  { role: 'user', maxLinePct: 10, maxInvoicePct: 5 },
  { role: 'employee', maxLinePct: 10, maxInvoicePct: 5 },
];

export class DiscountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DiscountError';
  }
}

export function getDiscountLimits(role: UserRole): DiscountRule {
  const found = DISCOUNT_RULES.find(r => r.role === role);
  // Fallback to employee limits (most restrictive) for unknown roles
  return found ?? DISCOUNT_RULES.find(r => r.role === 'employee') ?? DISCOUNT_RULES[4];
}

/** Validate a line discount against role limits */
export function validateLineDiscount(
  discount: number,
  lineTotal: number,
  role: UserRole
): void {
  if (discount < 0) throw new DiscountError('Discount cannot be negative');
  if (lineTotal <= 0) return; // Skip validation for zero/negative totals

  const pct = (discount / lineTotal) * 100;
  if (!Number.isFinite(pct)) return; // Guard against Infinity

  const limits = getDiscountLimits(role);

  if (pct > limits.maxLinePct) {
    throw new DiscountError(
      `Line discount ${pct.toFixed(1)}% exceeds your limit of ${limits.maxLinePct}%`
    );
  }
}

/** Validate invoice-level discount against role limits */
export function validateInvoiceDiscount(
  discount: number,
  subtotal: number,
  role: UserRole
): void {
  if (discount < 0) throw new DiscountError('Discount cannot be negative');
  if (subtotal <= 0) return; // Skip validation for zero/negative subtotals

  const pct = (discount / subtotal) * 100;
  if (!Number.isFinite(pct)) return; // Guard against Infinity

  const limits = getDiscountLimits(role);

  if (pct > limits.maxInvoicePct) {
    throw new DiscountError(
      `Invoice discount ${pct.toFixed(1)}% exceeds your limit of ${limits.maxInvoicePct}%`
    );
  }
}

/**
 * يرجع أقصى خصم مسموح للدور كنسبة مئوية من القيمة الأساسية.
 * يستخدم في واجهة الكاشير لتقييد الإدخال قبل حتى ما يوصل للتحقق.
 */
export function maxDiscountAmount(base: number, role: UserRole, kind: 'line' | 'invoice'): number {
  if (!Number.isFinite(base) || base <= 0) return 0;
  const limits = getDiscountLimits(role);
  const pct = kind === 'line' ? limits.maxLinePct : limits.maxInvoicePct;
  return Math.round(base * (pct / 100) * 100) / 100;
}

/** Detect abnormal discount patterns for analytics */
export function detectAbnormalDiscounts(
  discountAmounts: number[],
  threshold: number = 2
): { isAbnormal: boolean; avgDiscount: number; stdDev: number } {
  if (discountAmounts.length < 5) return { isAbnormal: false, avgDiscount: 0, stdDev: 0 };

  const avg = discountAmounts.reduce((s, v) => s + v, 0) / discountAmounts.length;
  const variance = discountAmounts.reduce((s, v) => s + Math.pow(v - avg, 2), 0) / discountAmounts.length;
  const stdDev = Math.sqrt(variance);

  const latest = discountAmounts[discountAmounts.length - 1];
  const isAbnormal = Math.abs(latest - avg) > threshold * stdDev;

  return { isAbnormal, avgDiscount: Math.round(avg * 100) / 100, stdDev: Math.round(stdDev * 100) / 100 };
}
