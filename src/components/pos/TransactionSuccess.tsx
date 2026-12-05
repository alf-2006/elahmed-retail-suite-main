// ============================================================
// TransactionSuccess — Full-panel success state
// Remains visible until the cashier explicitly reprints or starts a new sale
// ============================================================

import { CheckCircle2, Receipt } from 'lucide-react';

interface TransactionSuccessProps {
    invoiceNumber: string;
    grandTotal: number;
    paymentMethod: string;
    change: number;
    onReprint: () => void;
    onNextSale: () => void;
}

const METHOD_LABELS: Record<string, string> = {
    cash: 'نقدي',
    card: 'بطاقة',
    split: 'مختلط',
    credit: 'آجل / دين عميل',
};

export default function TransactionSuccess({
    invoiceNumber,
    grandTotal,
    paymentMethod,
    change,
    onReprint,
    onNextSale,
}: TransactionSuccessProps) {
    return (
        <div
            className="flex flex-col h-full w-full items-center justify-center gap-6 animate-fade-in bg-card"
            role="region"
            aria-label="تمت العملية بنجاح"
        >
            {/* Big success icon */}
            <div className="relative">
                <div className="h-24 w-24 rounded-full bg-emerald-100 dark:bg-emerald-500/20 flex items-center justify-center animate-scale-in shadow-xl shadow-emerald-500/20">
                    <CheckCircle2 className="h-14 w-14 text-emerald-600 dark:text-emerald-400" />
                </div>
                {/* Ripple */}
                <div className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping" />
            </div>

            {/* Labels */}
            <div className="text-center space-y-1">
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">تمت العملية!</p>
                <p className="text-sm font-bold text-muted-foreground">{invoiceNumber}</p>
            </div>

            {/* Transaction detail chips */}
            <div className="flex flex-col items-center gap-2 w-full px-6">
                <div className="flex items-center justify-between w-full rounded-xl bg-muted/50 border border-border/50 px-4 py-3">
                    <span className="text-sm font-bold text-muted-foreground flex items-center gap-2">
                        <Receipt className="h-4 w-4" /> المبلغ
                    </span>
                    <span className="text-lg font-black text-foreground tabular-nums">
                        {grandTotal.toLocaleString('ar-EG')} ج.م
                    </span>
                </div>

                <div className="flex items-center justify-between w-full rounded-xl bg-muted/50 border border-border/50 px-4 py-2">
                    <span className="text-xs font-bold text-muted-foreground">طريقة الدفع</span>
                    <span className="text-sm font-bold text-foreground">{METHOD_LABELS[paymentMethod] ?? paymentMethod}</span>
                </div>

                {change > 0 && (
                    <div className="flex items-center justify-between w-full rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-4 py-2">
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">الفكة</span>
                        <span className="text-sm font-black tabular-nums text-emerald-600">
                            {change.toLocaleString('ar-EG')} ج.م
                        </span>
                    </div>
                )}
            </div>

            <div className="flex w-full flex-col gap-2 px-6">
                <button
                    type="button"
                    onClick={onReprint}
                    aria-label={`إعادة طباعة الفاتورة ${invoiceNumber}`}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-black text-white shadow-lg shadow-blue-600/20 transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                    <Receipt className="h-5 w-5" aria-hidden="true" />
                    إعادة طباعة الفاتورة
                </button>
                <button
                    type="button"
                    onClick={onNextSale}
                    aria-label="بدء بيع جديد"
                    className="h-11 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm font-black text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                    بيع جديد
                </button>
            </div>

            <p className="px-6 text-center text-xs text-muted-foreground font-medium">الفاتورة محفوظة. إعادة الطباعة لا تسجل بيعًا جديدًا؛ إلغاء الطباعة لا يلغي البيع.</p>
        </div>
    );
}
