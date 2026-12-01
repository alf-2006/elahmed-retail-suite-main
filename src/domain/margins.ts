// ============================================================
// ELAHMED RETAIL OS — Margin helpers
//
// نسبة الهامش كانت بتتحسب بقسمة الربح على إيراد المبيعات بس، بينما "صافي
// الربح" بيضم ربح الصيانة والإيرادات الأخرى. النتيجة: هامش صافي مضخّم
// (أحيانًا فوق 100%) لأن المقام ناقص. هنا المقام بيتحدد حسب نوع الربح.
// ============================================================

/** تقريب النسبة لرقم عشري واحد بأمان. */
export function roundPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

/**
 * نسبة هامش = الربح ÷ الإيراد × 100.
 * الإيراد صفر أو سالب معناها مفيش مبيعات: النسبة 0 بدل NaN/Infinity.
 */
export function marginPct(profit: number, revenue: number): number {
  if (!Number.isFinite(profit) || !Number.isFinite(revenue) || revenue <= 0) return 0;
  return roundPct((profit / revenue) * 100);
}

/** هامش إجمالي: ربح المبيعات ÷ إيراد المبيعات (بعد خصم المرتجعات). */
export function grossMarginPct(grossProfit: number, salesRevenue: number): number {
  return marginPct(grossProfit, salesRevenue);
}

/**
 * هامش صافي: صافي الربح ÷ (مبيعات + صيانة + إيرادات أخرى).
 * الإيرادات الأخرى والإيراد الناتج عن الصيانة جزء من المقام لأن ربحهم
 * داخل البسط، وإلا النسبة تطلع أعلى من الحقيقة.
 */
export function netMarginPct(netProfit: number, revenueParts: number[]): number {
  const revenue = revenueParts.reduce((sum, part) => sum + (Number.isFinite(part) ? part : 0), 0);
  return marginPct(netProfit, revenue);
}
