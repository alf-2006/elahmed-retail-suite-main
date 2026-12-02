// ============================================================
// dayRevenue.ts — صافي إيراد يوم واحد بتوقيت المحل
// ============================================================
// «مبيعات اليوم» في الداشبورد كانت بتحسب تاريخ UTC (startsWith على ISO)
// وتجمع إجمالي الفواتير بدون خصم مرتجعات اليوم، فكانت بتختلف عن
// «صافي المبيعات» لنفس اليوم وبتغلط عند حدود منتصف الليل بتوقيت مصر.
import type { ReturnRecord, Sale } from '@/domain/types';
import { toCairoDateKey } from '@/domain/cairoCalendar';
import { summarizeReturns } from './returnsAnalytics';

export interface DayRevenue {
  /** إجمالي الفواتير (قبل المرتجعات) */
  gross: number;
  /** ما اترد للعملاء في نفس اليوم */
  refund: number;
  /** الصافي = الإجمالي − المرتجعات (قد يكون سالبًا في يوم مرتجعات) */
  net: number;
  /** عدد الفواتير الفعالة */
  invoices: number;
}

export function summarizeDayRevenue(
  sales: Sale[],
  returns: ReturnRecord[],
  allSales: Sale[],
  dayKey: string,
): DayRevenue {
  const daySales = (Array.isArray(sales) ? sales : []).filter((sale) => toCairoDateKey(sale.date) === dayKey);
  const gross = daySales.reduce((sum, sale) => sum + Number(sale.total ?? 0), 0);
  const dayReturns = (Array.isArray(returns) ? returns : []).filter((record) => toCairoDateKey(record.date) === dayKey);
  const refund = summarizeReturns(dayReturns, allSales).refund;
  const net = Math.round((gross - refund) * 100) / 100;
  return { gross, refund, net, invoices: daySales.length };
}
