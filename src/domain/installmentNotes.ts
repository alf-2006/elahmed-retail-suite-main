// ============================================================
// ELAHMED RETAIL OS — Installment payment notes
// ------------------------------------------------------------
// The UI pre-fills the note as "دفعة القسط رقم N" (N = month the
// cashier thinks is next), but the payment is actually allocated
// FIFO across the schedule. The old code only rewrote notes that
// started with "دفعة للقسط رقم" (extra ل), so most payments kept a
// month number that contradicted the real allocation.
// ============================================================

const AUTO_MONTH_NOTE = /^دفعة\s+(?:ال|لل|ل)?قسط\s+رقم/;

/**
 * Note for a recorded installment payment. Month-number notes are replaced by
 * the real FIFO allocation; custom notes are kept with the allocation appended.
 */
export function buildPaymentNote(note: string | undefined | null, paidMonths: string): string {
  const trimmed = (note ?? '').trim();
  const months = paidMonths || '—';
  if (!trimmed || AUTO_MONTH_NOTE.test(trimmed)) {
    return `دفعة للأقساط المنقضية آلياً: ${months}`;
  }
  if (trimmed.includes('آلياً') || trimmed.includes('توجيه آلي')) return trimmed;
  return `${trimmed} (توجيه آلي للأقساط: ${months})`;
}
