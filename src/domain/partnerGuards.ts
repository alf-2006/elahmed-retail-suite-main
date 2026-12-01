// ============================================================
// حماية بيانات الشركاء
// صفحة الشركاء كانت بتحذف الشريك ورصيده عليه فلوس بدون أي تحذير،
// وكانت بتسمح بتغيير الرصيد مباشرة من نموذج التعديل بدون سبب أو أثر في سجل التدقيق.
// ============================================================

export interface PartnerLike {
  id: string;
  name: string;
  phone?: string;
  balance: number;
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** يحوّل الأرقام العربية/الفارسية لأرقام إنجليزية ويشيل المسافات والشرطات. */
export function normalizePartnerPhone(phone: string | undefined | null): string {
  const text = String(phone ?? '');
  let out = '';
  for (const ch of text) {
    const idx = ARABIC_DIGITS.indexOf(ch);
    if (idx >= 0) out += String(idx);
    else if ('۰۱۲۳۴۵۶۷۸۹'.includes(ch)) out += String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch));
    else if (/\d/.test(ch)) out += ch;
  }
  return out.replace(/^\+?20/, '0').replace(/^0020/, '0');
}

/**
 * سبب رفض حذف الشريك، أو null لو مسموح.
 * شريك عليه أو له رصيد لا يُحذف لأن الحذف بيضيّع فلوس مستحقة/مطلوبة بدون أثر.
 */
export function partnerDeletionError(partner: PartnerLike): string | null {
  const balance = Number.isFinite(Number(partner.balance)) ? Number(partner.balance) : 0;
  if (Math.abs(balance) >= 0.01) {
    const direction = balance > 0 ? 'له' : 'عليه';
    return `لا يمكن حذف "${partner.name}" وله/عليه رصيد ${Math.abs(balance).toLocaleString('ar-EG')} ج.م (${direction} رصيد). سوّي الرصيد صفر الأول من «تسوية الرصيد».`;
  }
  return null;
}

/** يمنع تكرار نفس الاسم مع نفس الهاتف (أو نفس الاسم بدون هاتف) في القائمة. */
export function partnerDuplicateError(
  partners: readonly PartnerLike[],
  candidate: { name: string; phone?: string },
  editId?: string | null,
): string | null {
  const name = String(candidate.name ?? '').trim().toLowerCase();
  const phone = normalizePartnerPhone(candidate.phone);
  const duplicate = partners.find(p => {
    if (editId && p.id === editId) return false;
    const sameName = String(p.name ?? '').trim().toLowerCase() === name;
    if (!sameName) return false;
    const samePhone = normalizePartnerPhone(p.phone) === phone;
    return samePhone;
  });
  return duplicate ? `يوجد شريك بنفس الاسم${phone ? ' والهاتف' : ''}: "${duplicate.name}"` : null;
}

/** سبب مرفوض لتسوية رصيد، أو null لو مقبولة. */
export function partnerBalanceAdjustmentError(
  currentBalance: number,
  newBalance: number,
  reason: string,
): string | null {
  if (!Number.isFinite(newBalance)) return 'الرصيد الجديد غير صحيح';
  if (!Number.isFinite(currentBalance)) return 'الرصيد الحالي غير صحيح';
  if (Math.abs(newBalance - currentBalance) < 0.01) return 'الرصيد الجديد مطابق للرصيد الحالي';
  if (!String(reason ?? '').trim()) return 'لازم تكتب سبب تسوية الرصيد';
  if (String(reason).trim().length < 3) return 'سبب التسوية قصير جدًا';
  return null;
}
