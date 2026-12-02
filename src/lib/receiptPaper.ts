import { STORAGE_KEYS } from '@/config';

export type ReceiptPaperWidth = 58 | 80;

/**
 * Resolve the thermal paper width used by both sale and repair receipts.
 * An explicit paperWidth wins; the legacy printer name is only a fallback.
 */
export function getConfiguredReceiptPaperWidth(): ReceiptPaperWidth {
  const raw = localStorage.getItem(STORAGE_KEYS.APP_SETTINGS);
  const settings = raw ? JSON.parse(raw) : {};
  return Number(settings.paperWidth) === 58
    || (settings.paperWidth === undefined && String(settings.printerName || '').includes('58'))
    ? 58
    : 80;
}

export function receiptPaperPadding(width: ReceiptPaperWidth): number {
  return width === 58 ? 3 : 5;
}
