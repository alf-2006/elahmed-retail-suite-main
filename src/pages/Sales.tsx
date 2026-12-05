import { VOID_REASON_MAX } from '@/domain/voidReason';
import { Search, Ban, ChevronLeft, ChevronRight, Download, RotateCcw, ExternalLink, Printer } from 'lucide-react';
import { exportToExcel, SALES_COLUMNS, prepareSalesForExport } from '@/services/excelService';
import { useState, useMemo, useEffect, useDeferredValue } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { getAllSales, saveSale } from '@/repositories/saleRepository';
import { saveAuditEntries } from '@/repositories/auditRepository';
import { updateProductQuantity, getAllInventoryProducts } from '@/repositories/productRepository';
import { saveMovements } from '@/repositories/stockRepository';
import { markInvoiceReturned, voidSale } from '@/services/saleService';
import { printInvoice } from '@/services/invoicePrinter';
import { reverseSalePayment } from '@/data/walletsData';
import { voidCustomerDebtBySaleId } from '@/data/customerDebtData';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Sale } from '@/domain/types';

// NEW: Quick return dialog imports
import { getReturnedQuantitiesBySaleId } from '@/data/returnsData';
import { registerQuickReturn } from '@/services/quickReturnService';
import { calculateNetUnitPrice } from '@/domain/returns';
import { Check, X } from 'lucide-react';
import { useRefreshableMemo } from '@/hooks/useRefreshableMemo';
import { getErrorMessage } from '@/lib/errors';
import { toLocalDateKey } from '@/domain/dateKeys';

const PAGE_SIZE = 20;

const paymentLabels: Record<string, string> = {
  cash: 'نقدي',
  card: 'بطاقة',
  split: 'مختلط',
  credit: 'آجل / دين',
};

const IC = "w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all";
const SALES_ACTION_BUTTON = "min-h-10 min-w-10 shrink-0 rounded-lg p-1.5 text-muted-foreground transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

// NEW: Quick Return Dialog component
function QuickReturnDialog({ sale, onClose, onDone }: { sale: Sale; onClose: () => void; onDone: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const returnedQtys = getReturnedQuantitiesBySaleId(sale.id);
  const [items, setItems] = useState(
    sale.items.map(item => {
      const already = returnedQtys[item.productId] ?? 0;
      const availableQty = Math.max(0, item.qty - already);
      return {
        productId: item.productId,
        name: item.name,
        soldQty: item.qty,
        availableQty,
        // السعر الصافي بعد الخصومات — الاسترداد لا يكون أكبر مما دفعه العميل
        price: calculateNetUnitPrice(sale, item),
        // الافتراضي: إرجاع كل الكمية المتاحة فورًا
        returnQty: availableQty,
        reason: '',
        batches: item.batches,
      };
    })
  );
  const [returnDate] = useState(toLocalDateKey(new Date()));

  const updateItem = (idx: number, key: 'returnQty' | 'reason', value: string | number) => {
    setItems(prev => prev.map((it, i) => i === idx ? { ...it, [key]: value } : it));
  };

  const handleConfirm = async () => {
    if (!user?.id) {
      toast({ title: 'خطأ', description: 'يجب تسجيل الدخول لإجراء الإرجاع', variant: 'destructive' });
      return;
    }
    const toReturn = items.filter(i => i.returnQty > 0);
    if (toReturn.length === 0) {
      toast({ title: 'خطأ', description: 'حدد كمية مرتجعة لمنتج واحد على الأقل', variant: 'destructive' });
      return;
    }
    const reason = toReturn.map(i => i.reason.trim() ? `${i.name}: ${i.reason.trim()}` : i.name).join(' | ') || 'مرتجع مبيعات';
    try {
      const result = await registerQuickReturn({
        sale,
        lines: items,
        reason,
        processedBy: user?.id || 'system',
        returnDate,
      });
      if (result.fullyReturned) {
        // تبقى الفاتورة في السجل كمرتجعة بدل حذفها حتى لا تتغير تقارير الفترات
        // السابقة، ويظل بإمكان المحاسب مراجعتها وطباعتها.
        const { returnedSale, auditEntry } = markInvoiceReturned(sale, result.returnRecordId, user.id);
        saveSale(returnedSale);
        saveAuditEntries([auditEntry]);
        if (sale.paymentMethod === 'credit') voidCustomerDebtBySaleId(sale.id);
      }
      toast({
        title: result.fullyReturned ? '✅ تم إرجاع الفاتورة بالكامل' : '✅ تم تسجيل المرتجع',
        description: result.walletPosted
          ? `استرداد: ${result.totalRefund.toLocaleString()} ج.م — تم خصمه من الخزنة`
          : `استرداد: ${result.totalRefund.toLocaleString()} ج.م`,
      });
      onDone();
      onClose();
    } catch (err) {
      toast({ title: 'تعذر الإرجاع', description: getErrorMessage(err), variant: 'destructive' });
    }
  };
  const totalRefund = items.reduce((s, i) => s + i.returnQty * i.price, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm px-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl animate-scale-in max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()} dir="rtl">
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-500/15">
            <RotateCcw className="h-5 w-5 text-rose-600" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-foreground">إرجاع سريع</h3>
            <p className="text-xs text-muted-foreground">{sale.invoiceNumber}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق نافذة الإرجاع السريع" className="rounded-lg p-1.5 hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"><X className="h-4 w-4" /></button>
        </div>

        {/* Items */}
        <div className="space-y-3 mb-4">
          {items.map((item, i) => (
            <div key={item.productId} className="rounded-xl border border-border bg-muted/20 p-3 space-y-2">
              <div className="flex justify-between items-start">
                <p className="text-sm font-medium text-foreground">{item.name}</p>
                <span className="text-xs text-muted-foreground">متاح: {item.availableQty}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">كمية الإرجاع</label>
                  <input
                    type="number" min={0} max={item.availableQty} value={item.returnQty}
                    onChange={e => updateItem(i, 'returnQty', Math.max(0, Math.min(item.availableQty, +e.target.value)))}
                    className={IC} disabled={item.availableQty === 0}
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">السبب</label>
                  <input value={item.reason} onChange={e => updateItem(i, 'reason', e.target.value)} placeholder="عيب، تغيير..." className={IC} />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Total */}
        {totalRefund > 0 && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 p-3 flex justify-between items-center mb-4">
            <span className="text-sm text-rose-700 dark:text-rose-300">إجمالي الاسترداد</span>
            <span className="font-bold text-rose-700 dark:text-rose-300">{totalRefund.toLocaleString()} ج.م</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2">
          <button onClick={handleConfirm} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 py-2.5 text-sm font-semibold text-white transition-all">
            <Check className="h-4 w-4" /> تأكيد الإرجاع
          </button>
          <button
            type="button"
            onClick={() => { onClose(); navigate(`/returns?invoice=${encodeURIComponent(sale.invoiceNumber)}&saleId=${encodeURIComponent(sale.id)}`); }}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-border px-3 py-2.5 text-xs font-medium hover:bg-muted transition-colors"
            title="فتح في صفحة المرتجعات"
            aria-label="فتح في صفحة المرتجعات"
          >
            <ExternalLink className="h-3.5 w-3.5" /> صفحة المرتجعات
          </button>
        </div>
      </div>
    </div>
  );
}

/** 10,500.00 — فواصل آلاف أوضح في جدول الفواتير. */
function fmtAmount(value: number): string {
  return (Number.isFinite(value) ? value : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const Sales = () => {
  const { t } = useLanguage();
  const { user, isOwner } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [showVoided, setShowVoided] = useState(false);
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search);

  // NEW: quick return dialog state
  const [quickReturnSale, setQuickReturnSale] = useState<Sale | null>(null);

  useEffect(() => {
    const handleStorage = (e: StorageEvent | CustomEvent) => {
      const key = 'key' in e ? e.key : (e as CustomEvent).detail?.key;
      if (key && (key.startsWith('gx_') || key.startsWith('elahmed_'))) setRefreshKey(k => k + 1);
    };
    window.addEventListener('storage', handleStorage as EventListener);
    window.addEventListener('local-storage', handleStorage as EventListener);
    return () => {
      window.removeEventListener('storage', handleStorage as EventListener);
      window.removeEventListener('local-storage', handleStorage as EventListener);
    };
  }, []);

  const allSales = useRefreshableMemo(() => getAllSales(), refreshKey);
  const activeSales = useMemo(() => allSales.filter((sale) => !sale.voidedAt), [allSales]);
  const visibleSales = showVoided ? allSales : activeSales;
  const hiddenVoidedCount = allSales.length - activeSales.length;

  const filtered = useMemo(() => {
    const normalizedSearch = deferredSearch.trim().toLowerCase();
    return visibleSales.filter((sale) => {
      if (!normalizedSearch) return true;
      return sale.invoiceNumber.toLowerCase().includes(normalizedSearch) ||
        sale.employee.toLowerCase().includes(normalizedSearch);
    }).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  }, [deferredSearch, visibleSales]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = useMemo(() => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [filtered, page]);
  const emptyStateMessage = useMemo(() => {
    if (showVoided || hiddenVoidedCount === 0) return 'لا توجد فواتير';
    if (search.trim()) return `لا توجد فواتير مطابقة. يوجد ${hiddenVoidedCount} فاتورة ملغاة مخفية من العرض الحالي.`;
    return `لا توجد فواتير نشطة. يوجد ${hiddenVoidedCount} فاتورة ملغاة ويمكن عرضها من الفلتر.`;
  }, [hiddenVoidedCount, search, showVoided]);

  useEffect(() => { setPage(1); }, [search, showVoided]);
  useEffect(() => { setPage((current) => Math.min(current, totalPages)); }, [totalPages]);

  const [voidReason, setVoidReason] = useState('');
  const [showVoidDialog, setShowVoidDialog] = useState<{ saleId: string; invoiceNumber: string } | null>(null);

  const handleVoidConfirm = async () => {
    if (!showVoidDialog || !voidReason.trim()) return;
    try {
      const sale = allSales.find(s => s.id === showVoidDialog.saleId);
      if (!sale) return;
      const productMap = Object.fromEntries(getAllInventoryProducts().map((product) => [product.id, product]));
      const { voidedSale, auditEntry, stockMovements } = voidSale(sale, voidReason.trim(), user?.id || 'admin', productMap);
      saveSale(voidedSale);
      saveMovements(stockMovements);
      saveAuditEntries([auditEntry]);
      if (sale.paymentMethod === 'credit') voidCustomerDebtBySaleId(sale.id);
      stockMovements.forEach((movement) => updateProductQuantity(movement.productId, movement.newQuantity));
      try { await reverseSalePayment(sale); } catch {
        toast({ title: 'تم إلغاء الفاتورة مع ملاحظة', description: 'تعذر عكس الحركة المالية من الخزنة.' });
      }
      setRefreshKey(k => k + 1);
      toast({ title: '✅ تم إلغاء الفاتورة', description: `${showVoidDialog.invoiceNumber} — ${voidReason}` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ غير متوقع';
      toast({ title: 'خطأ', description: msg, variant: 'destructive' });
    }
    setShowVoidDialog(null);
    setVoidReason('');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-foreground">{t('sales.title')}</h1>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
            <input type="checkbox" checked={showVoided} onChange={e => setShowVoided(e.target.checked)} className="rounded border-border" />
            عرض الملغية
          </label>
          <button onClick={() => exportToExcel({ data: prepareSalesForExport(allSales), columns: SALES_COLUMNS, fileName: 'المبيعات' })}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-all shadow-sm">
            <Download className="h-3.5 w-3.5" /> تصدير Excel
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="بحث في الفواتير..."
            className="w-full rounded-lg border border-input bg-card ps-10 pe-4 py-2 text-sm text-card-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
        </div>
        <p className="text-xs text-muted-foreground">{filtered.length} فاتورة</p>
      </div>

      {!showVoided && hiddenVoidedCount > 0 && (
        <div className="rounded-xl border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          {paged.length === 0 ? emptyStateMessage : `العرض الحالي يخفي ${hiddenVoidedCount} فاتورة ملغاة، لكن التصدير يشمل كل الفواتير.`}
        </div>
      )}

      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden mb-8">
        <div className="overflow-x-auto pb-2">
          <table className="w-full text-sm min-w-[700px]">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('sales.invoice')}</th>
                <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('sales.date')}</th>
                <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('sales.items')}</th>
                <th className="px-4 py-3 text-end font-medium text-muted-foreground">{t('sales.amount')}</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground">طريقة الدفع</th>
                <th className="px-4 py-3 text-start font-medium text-muted-foreground">{t('sales.employee')}</th>
                {isOwner() && <th className="px-4 py-3 text-center font-medium text-muted-foreground">إجراءات</th>}
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr><td colSpan={7} className="py-12 text-center text-muted-foreground">لا توجد فواتير</td></tr>
              ) : paged.map(sale => (
                <tr key={sale.id} className={cn('border-b border-border last:border-0 hover:bg-muted/30 transition-colors', sale.voidedAt && 'opacity-50 line-through')}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">
                    {sale.invoiceNumber}
                    {sale.voidedAt && <span className="ms-2 text-[10px] text-destructive font-bold no-underline">(ملغية)</span>}
                    {!sale.voidedAt && sale.status === 'returned' && <span className="ms-2 text-[10px] text-rose-600 font-bold no-underline">(مرتجعة بالكامل)</span>}
                    {sale.customerName && <p className="mt-0.5 font-sans text-[10px] font-normal text-muted-foreground">{sale.customerName}</p>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{new Date(sale.date).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="px-4 py-3">
                    <div className="space-y-0.5">
                      {sale.items.map((item, i) => (<p key={i} className="text-xs text-card-foreground">{item.qty}× {item.name}</p>))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-end">
                    <p className="font-semibold text-card-foreground">{fmtAmount(sale.total)} ج.م</p>
                    <p className="text-xs text-chart-3" title="الربح التقديري">ربح: +{fmtAmount(sale.grossProfit)} ج.م</p>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium',
                      sale.paymentMethod === 'cash' ? 'bg-chart-3/10 text-chart-3' :
                        sale.paymentMethod === 'card' ? 'bg-primary/10 text-primary' : 'bg-warning/10 text-warning')}>
                      {paymentLabels[sale.paymentMethod] || sale.paymentMethod}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{sale.employee}</td>
                  {isOwner() && (
                    <td className="px-4 py-3 text-center">
                      {!sale.voidedAt && sale.status !== 'returned' && (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                printInvoice(sale);
                              } catch (err) {
                                toast({ title: 'خطأ', description: getErrorMessage(err) || 'فشلت الطباعة', variant: 'destructive' });
                              }
                            }}
                            title="طباعة الفاتورة"
                            aria-label="طباعة الفاتورة"
                            className={cn(SALES_ACTION_BUTTON, 'hover:text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-500/15')}
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                          {/* NEW: Quick return button */}
                          <button
                            type="button"
                            onClick={() => setQuickReturnSale(sale)}
                            title="إرجاع سريع"
                            aria-label="إرجاع سريع"
                            className={cn(SALES_ACTION_BUTTON, 'hover:text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-500/15')}
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                          {/* NEW: Navigate to returns page */}
                          <button
                            type="button"
                            onClick={() => navigate(`/returns?invoice=${encodeURIComponent(sale.invoiceNumber)}&saleId=${encodeURIComponent(sale.id)}`)}
                            title="فتح في صفحة المرتجعات"
                            aria-label="فتح في صفحة المرتجعات"
                            className={cn(SALES_ACTION_BUTTON, 'hover:text-blue-600 hover:bg-blue-100 dark:hover:bg-blue-500/15')}
                          >
                            <ExternalLink className="h-4 w-4" />
                          </button>
                          {/* Existing void button */}
                          <button
                            type="button"
                            onClick={() => { setShowVoidDialog({ saleId: sale.id, invoiceNumber: sale.invoiceNumber }); setVoidReason(''); }}
                            title="إلغاء الفاتورة"
                            aria-label="إلغاء الفاتورة"
                            className={cn(SALES_ACTION_BUTTON, 'hover:text-destructive hover:bg-destructive/10')}
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted disabled:opacity-40 transition-colors">
              <ChevronRight className="h-3.5 w-3.5" /> السابق
            </button>
            <span className="text-xs text-muted-foreground">صفحة {page} من {totalPages}</span>
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
              className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted disabled:opacity-40 transition-colors">
              التالي <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Void Dialog */}
      {showVoidDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm px-4" onClick={() => setShowVoidDialog(null)}>
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl animate-scale-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 dark:bg-red-500/15">
                <Ban className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <h3 className="font-bold text-foreground">إلغاء الفاتورة</h3>
                <p className="text-xs text-muted-foreground">{showVoidDialog.invoiceNumber}</p>
              </div>
            </div>
            <div className="mb-4">
              <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">سبب الإلغاء *</label>
              <input value={voidReason} maxLength={VOID_REASON_MAX} onChange={e => setVoidReason(e.target.value)} placeholder="أدخل سبب إلغاء الفاتورة..." autoFocus
                className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div className="flex gap-2">
              <button onClick={handleVoidConfirm} disabled={!voidReason.trim()}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 py-2.5 text-sm font-bold text-white transition-all">
                <Ban className="h-4 w-4" /> تأكيد الإلغاء
              </button>
              <button onClick={() => setShowVoidDialog(null)} className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-muted transition-colors">
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NEW: Quick Return Dialog */}
      {quickReturnSale && (
        <QuickReturnDialog
          sale={quickReturnSale}
          onClose={() => setQuickReturnSale(null)}
          onDone={() => setRefreshKey(k => k + 1)}
        />
      )}
    </div>
  );
};

export default Sales;
