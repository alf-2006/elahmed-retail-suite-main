// ============================================================
// storageUsage.ts — تقدير مساحة localStorage بشكل متسق
// ============================================================
// المراقب القديم كان بيقول "المساحة المستخدمة: 9.71 MB من أصل 5 MB" —
// رقم أكبر من الحد نفسه، ومش بيفتح على أي كتابة جديدة (بيفحص كل ساعة بس).
export interface StorageUsage {
  /** الحجم المقدّر بالبايت */
  usedBytes: number;
  /** سعة التخزين المقدّرة بالبايت */
  quotaBytes: number;
  /** النسبة 0..100 */
  percent: number;
}

/** سعة افتراضية: كروم/فايرفوكس بيدوا ~10 ميجا بايت (5 مليون حرف UTF-16). */
export const DEFAULT_STORAGE_QUOTA_BYTES = 10 * 1024 * 1024;

export function estimateStorageUsage(totalChars: number, quotaBytes: number = DEFAULT_STORAGE_QUOTA_BYTES): StorageUsage {
  const chars = Number.isFinite(totalChars) && totalChars > 0 ? totalChars : 0;
  const quota = Number.isFinite(quotaBytes) && quotaBytes > 0 ? quotaBytes : DEFAULT_STORAGE_QUOTA_BYTES;
  const usedBytes = Math.round(chars * 2);
  return { usedBytes, quotaBytes: quota, percent: Math.min(100, Math.round((usedBytes / quota) * 1000) / 10) };
}

export function formatStorageSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(mb >= 1 ? 1 : 2)} ميجا`;
}
