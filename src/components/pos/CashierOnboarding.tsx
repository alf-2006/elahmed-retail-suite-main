import { useState } from 'react';
import { BookOpen, CheckCircle2, ChevronDown, ClipboardCheck, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const STEPS = [
  'ابحث عن المنتج أو امسح الباركود ثم طابق الاسم والكمية.',
  'راجع السلة والعميل والخصم قبل الانتقال للدفع.',
  'بعد التأكيد انتظر النتيجة؛ عند الشك تحقّق من المبيعات ولا تعِد المحاولة فورًا.',
];

export default function CashierOnboarding() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);

  if (!open) return null;

  return (
    <aside
      className="shrink-0 border-b border-blue-200/70 bg-blue-50/70 px-4 py-2.5 dark:border-blue-500/20 dark:bg-blue-500/10"
      aria-labelledby="cashier-onboarding-title"
      data-testid="cashier-onboarding"
    >
      <div className="mx-auto flex max-w-[1600px] items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white" aria-hidden="true">
          <ClipboardCheck className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 id="cashier-onboarding-title" className="text-sm font-black text-blue-950 dark:text-blue-100">
              تذكير الكاشير
            </h2>
            <span className="text-xs text-blue-800/80 dark:text-blue-200/80">٣ خطوات قبل وبعد كل بيع</span>
          </div>
          <div className="mt-2 grid gap-1.5 text-xs text-blue-950 dark:text-blue-50 sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <div key={step} className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-300" aria-hidden="true" />
                <span><strong>{index + 1}.</strong> {step}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/help')}
              className="inline-flex min-h-7 items-center gap-1 rounded-md border border-blue-300 bg-white/80 px-2.5 py-1 text-xs font-bold text-blue-800 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-blue-400/40 dark:bg-blue-950/30 dark:text-blue-100 dark:hover:bg-blue-950/50"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              افتح دليل الكاشير
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-blue-800/80 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-blue-200 dark:hover:bg-blue-500/20"
              aria-label="إخفاء تذكير الكاشير"
            >
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              إخفاء
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-md text-blue-800/70 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-blue-200 dark:hover:bg-blue-500/20"
          aria-label="إغلاق تذكير الكاشير"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
