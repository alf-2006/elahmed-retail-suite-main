// ============================================================
// تخطيط تسميات الباركود
// 4 تسميات بعرض 6 سم = 24 سم + الفواصل > عرض A4 القابل للطباعة (~19 سم)،
// فكانت التسمية الرابعة بتطلع مقصوصة على الطرف. هنا بيتحسب عرض التسمية
// المناسب لعدد التسميات في الصف عشان كل حاجة تدخل في الورقة.
// ============================================================

/** عرض ورقة A4 القابل للطباعة بعد هوامش 10 مم من الجانبين. */
export const A4_PRINTABLE_WIDTH_MM = 190;
/** المسافة بين التسميات في الصف (4px). */
const GAP_MM = 1.1;
/** أقل عرض مقبول لتسمية الباركود. */
export const MIN_LABEL_WIDTH_MM = 40;
/** العرض الافتراضي للتسمية (6 سم). */
export const DEFAULT_LABEL_WIDTH_MM = 60;

export interface LabelLayout {
  labelsPerRow: number;
  widthCm: number;
  /** ارتفاع التسمية ثابت 3 سم. */
  heightCm: number;
}

/** يرجّع عرض التسمية بالسنتيمتر اللي يخلي عدد التسميات يدخل في عرض A4. */
export function labelLayoutFor(labelsPerRow: number): LabelLayout {
  const perRow = Math.min(4, Math.max(1, Math.floor(Number.isFinite(labelsPerRow) ? labelsPerRow : 3)));
  const available = A4_PRINTABLE_WIDTH_MM - GAP_MM * (perRow - 1);
  const raw = available / perRow;
  const mm = Math.min(DEFAULT_LABEL_WIDTH_MM, Math.max(MIN_LABEL_WIDTH_MM, Math.floor(raw * 10) / 10));
  return { labelsPerRow: perRow, widthCm: mm / 10, heightCm: 3 };
}

/** هل التخطيط بيدخل في عرض الورقة؟ (يستخدم في الاختبارات والتحقق) */
export function labelLayoutFitsA4(labelsPerRow: number): boolean {
  const layout = labelLayoutFor(labelsPerRow);
  return layout.labelsPerRow * layout.widthCm * 10 + GAP_MM * (layout.labelsPerRow - 1) <= A4_PRINTABLE_WIDTH_MM + 0.01;
}
