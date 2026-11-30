// ============================================================
// قواعد تحويل المحفظة ↔ الخزنة النقدية (تبويب التحويلات في نقطة البيع)
//
// Bug: في وضع «سحب» كان الكود بيضيف المبلغ لمحفظة الشبكة الأول، وبعدها
// يسحب نفس المبلغ من الخزنة النقدية. لو كاش الخزنة مش كافي، السحب بيرمي
// خطأ بعد ما الإيداع اتحفظ فعلاً — فتزيد محفظة الشبكة بدون ما يخرج كاش،
// وتظهر للمستخدم رسالة «رصيد غير كافٍ» رغم إن العملية اتسجلت جزئيًا.
//
// الحل: نتحقق من كفاية الرصيد على الجهتين قبل أي كتابة.
// ============================================================

export type TransferActionMode = 'withdraw' | 'deposit' | 'deferred';

export interface TransferBalanceCheck {
    mode: TransferActionMode;
    amount: number;
    /** رصيد محفظة الشبكة المختارة (فودافون كاش/اتصالات/... إلخ) */
    walletBalance: number;
    /** رصيد الخزنة النقدية الافتراضية */
    cashBalance: number;
}

export const TRANSFER_MAX_AMOUNT = 10_000_000;

/**
 * ترجع رسالة الخطأ العربية لو الرصيد مش كافي، أو null لو العملية ممكنة.
 * لازم تتنادي قبل أي إيداع/سحب عشان ما يحصلش تسجيل جزئي.
 */
export function transferBalanceError({ mode, amount, walletBalance, cashBalance }: TransferBalanceCheck): string | null {
    if (mode === 'deferred') return null;
    if (!Number.isFinite(amount) || amount <= 0) {
        return 'أدخل مبلغ تحويل أكبر من صفر';
    }
    if (amount > TRANSFER_MAX_AMOUNT) {
        return `مبلغ التحويل أكبر من الحد المسموح (${TRANSFER_MAX_AMOUNT.toLocaleString('en-US')} ج.م)`;
    }

    if (mode === 'withdraw' && cashBalance < amount) {
        return `كاش الخزنة غير كافٍ. المتاح في الصندوق: ${cashBalance.toLocaleString('ar-EG')} ج.م، المطلوب: ${amount.toLocaleString('ar-EG')} ج.م`;
    }
    if (mode === 'deposit' && walletBalance < amount) {
        return `رصيد المحفظة غير كافٍ. المتاح: ${walletBalance.toLocaleString('ar-EG')} ج.م، المطلوب: ${amount.toLocaleString('ar-EG')} ج.م`;
    }
    return null;
}
