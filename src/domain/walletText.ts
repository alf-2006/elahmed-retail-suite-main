/**
 * حدود أطوال نصوص المحافظ والخزنة: اسم المحفظة وسبب/بيان العملية.
 */
export const WALLET_NAME_MAX = 60;
export const WALLET_REASON_MAX = 300;

export function walletNameError(name: string): string | null {
  const value = name.trim();
  if (!value) return 'اسم المحفظة مطلوب';
  if (value.length > WALLET_NAME_MAX) return `اسم المحفظة طويل جدًا — الحد الأقصى ${WALLET_NAME_MAX} حرف`;
  return null;
}

export function walletReasonError(reason: string): string | null {
  const value = reason.trim();
  if (!value) return 'أدخل سبب العملية';
  if (value.length > WALLET_REASON_MAX) return `سبب العملية طويل جدًا — الحد الأقصى ${WALLET_REASON_MAX} حرف`;
  return null;
}

export function normalizeWalletName(name: string): string {
  return name.trim().slice(0, WALLET_NAME_MAX);
}

export function normalizeWalletReason(reason: string): string {
  return reason.trim().slice(0, WALLET_REASON_MAX);
}
