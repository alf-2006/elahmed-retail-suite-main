/**
 * @deprecated Import calculation helpers from `@/domain/calculations/money`.
 * This compatibility barrel is retained for existing downstream imports.
 */
export {
  toCents,
  fromCents,
  addMoney,
  subtractMoney,
  multiplyMoney,
  calcMarginPct,
} from '@/domain/calculations/money';
