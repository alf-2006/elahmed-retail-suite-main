/**
 * @deprecated Import pure sales analytics from `@/domain/calculations/salesAnalytics`.
 * This compatibility barrel is retained for existing downstream imports.
 */
export {
  isVoidedSale,
  filterActiveSales,
  sumSaleRevenue,
  sumSaleProfit,
  summarizeSales,
  inDateRange,
  filterSalesByDateRange,
} from '@/domain/calculations/salesAnalytics';
export type { SalesSummary } from '@/domain/calculations/salesAnalytics';
