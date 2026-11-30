/**
 * حدود أطوال نصوص المحافظ والخزنة: اسم المحفظة وسبب/بيان العملية.
 */
export const WALLET_NAME_MAX = 60;
export const WALLET_REASON_MAX = 300;

export function walletNameError(name: string, existingNames: readonly string[] = []): string | null {
  const value = name.trim();
  if (!value) return 'اسم المحفظة مطلوب';
  if (value.length > WALLET_NAME_MAX) return `اسم المحفظة طويل جدًا — الحد الأقصى ${WALLET_NAME_MAX} حرف`;
  const key = value.replace(/\s+/g, ' ').toLowerCase();
  const duplicate = existingNames.some(
    (existing) => existing.trim().replace(/\s+/g, ' ').toLowerCase() === key,
  );
  if (duplicate) return `يوجد محفظة بنفس الاسم "${value}" بالفعل`;
  return null;
}

export function walletReasonError(reason: string): string | null {
  const value = reason.trim();
  if (!value) return 'أدخل سبب العملية';
  if (value.length > WALLET_REASON_MAX) return `سبب العملية طويل جدًا — الحد الأقصى ${WALLET_REASON_MAX} حرف`;
  return null;
}

/**
 * يمنع حذف محفظة لا يزال بها رصيد، لأن الحذف يمسح كل حركاتها من السجل
 * فيختفي رصيدها من إجمالي الخزينة دون أي أثر محاسبي.
 */
export function walletDeleteError(balance: number): string | null {
  if (!Number.isFinite(balance)) return 'تعذر التحقق من رصيد المحفظة';
  if (Math.abs(balance) > 0.005) {
    return `لا يمكن حذف محفظة بها رصيد ${balance.toLocaleString('ar-EG')} ج.م — حوّل الرصيد لمحفظة أخرى أو اسحبه أولًا`;
  }
  return null;
}

export function normalizeWalletName(name: string): string {
  return name.trim().slice(0, WALLET_NAME_MAX);
}

export function normalizeWalletReason(reason: string): string {
  return reason.trim().slice(0, WALLET_REASON_MAX);
}
