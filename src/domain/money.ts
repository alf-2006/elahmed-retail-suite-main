/**
 * Shared limits for monetary inputs.
 *
 * A POS/retail app should never accept absurd amounts (e.g. 1e15 EGP) that
 * destroy wallet balances and reports because of a typo or a stuck key.
 */
export const MAX_MONEY_AMOUNT = 100_000_000; // 100 million EGP
/** Upper bound for a single line quantity (purchase invoices, stock edits…). */
export const MAX_ITEM_QUANTITY = 100_000;

export function isValidMoneyAmount(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= MAX_MONEY_AMOUNT;
}

/** Returns an Arabic validation message, or null when the amount is acceptable. */
export function moneyAmountError(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0) {
    return 'أدخل مبلغاً أكبر من صفر';
  }
  if (value > MAX_MONEY_AMOUNT) {
    return `الحد الأقصى للمبلغ ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م`;
  }
  return null;
}

/**
 * Balances (partners, suppliers, customers) can be negative — the partner owes
 * the shop — so only the absolute value is bounded. Still rejects NaN/Infinity.
 */
export function balanceAmountError(value: number): string | null {
  if (!Number.isFinite(value)) {
    return 'أدخل رصيداً صحيحاً';
  }
  if (Math.abs(value) > MAX_MONEY_AMOUNT) {
    return `الحد الأقصى للرصيد ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م (موجب أو سالب)`;
  }
  return null;
}
