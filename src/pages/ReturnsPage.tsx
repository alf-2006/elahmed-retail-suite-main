import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { Search, X, RotateCcw, Check, AlertCircle, History, ChevronDown, ChevronUp } from 'lucide-react';
import { Sale } from '@/domain/types';
import { restoreBatchQty } from '@/data/batchesData';
// NEW: import getReturnRecords for history table
import { getReturnedQuantitiesBySaleId, getReturnsBySaleId, addReturnRecord, getReturnRecords, reserveNextReturnNumber, StoredReturnRecord } from '@/data/returnsData';
import { calculateAlreadyReturnedQty, calculateNetUnitPriceForProduct, isFullReturn, planBatchRestoration, processReturn } from '@/domain/returns';
import { buildReturnSnapshot, describeReturnSnapshotChange, diffReturnSnapshot, soldQtyForProduct, type ReturnSnapshot } from '@/domain/returnSnapshot';
import { withLockAsync } from '@/lib/crossTabLock';
import { saveAuditEntries } from '@/repositories/auditRepository';
import { getAllInventoryProducts, updateProductQuantity } from '@/repositories/productRepository';
import { getActiveSales, saveSale } from '@/repositories/saleRepository';
import { saveMovements } from '@/repositories/stockRepository';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { recordSaleRefund } from '@/data/walletsData';
import { useConfirm } from '@/components/confirm/confirmContext';
import { BatchSaleResult } from '@/domain/types';
import { markInvoiceReturned } from '@/services/saleService';
import { RETURN_REASON_MAX, returnReasonError } from '@/domain/returnReason';
import { toLocalDateKey } from '@/domain/dateKeys';

interface ReturnedItem {
  productId: string;
  name: string;
  soldQty: number;
  availableQty: number;
  price: number;
  returnQty: number;
  reason: string;
  batches?: BatchSaleResult['batches'];
}

const IC = "w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all";

export default function ReturnsPage() {
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const { user } = useAuth();
  const location = useLocation();
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [foundSale, setFoundSale] = useState<Sale | null>(null);
  // بصمة الفاتورة وقت البحث: لو اتغيرت في تبويب تاني نوقف التنفيذ
  const [saleSnapshot, setSaleSnapshot] = useState<ReturnSnapshot | null>(null);
  const [returnItems, setReturnItems] = useState<ReturnedItem[]>([]);
  const [returnDate, setReturnDate] = useState(toLocalDateKey(new Date()));
  const [notFound, setNotFound] = useState(false);
  const [ambiguousInvoice, setAmbiguousInvoice] = useState(false);

  // NEW: history state
  const [returnHistory, setReturnHistory] = useState<StoredReturnRecord[]>([]);
  const [showHistory, setShowHistory] = useState(true);
  const [historyFilter, setHistoryFilter] = useState<'today' | 'week' | 'all'>('today');

  // Load history on mount and after each return
  const refreshHistory = useCallback(() => {
    setReturnHistory(getReturnRecords());
  }, []);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  // FIX: wrap handleSearchFor in useCallback so useEffect dependency is stable
  const handleSearchFor = useCallback((inv: string, idOnly = false) => {
    setNotFound(false);
    setAmbiguousInvoice(false);
    setFoundSale(null);
    setSaleSnapshot(null);
    setReturnItems([]);
    const sales = getActiveSales();
    const query = inv.trim();
    // Historical/imported receipts may share a display number. Never choose
    // the first match silently or fall back from an explicit sale ID.
    const matches = sales.filter(s => s.id === query ||
      (!idOnly && s.invoiceNumber.toLowerCase() === query.toLowerCase()));
    if (matches.length > 1) {
      setAmbiguousInvoice(true);
      return;
    }
    const sale = matches[0];
    if (sale) {
      const returnedQuantities = getReturnedQuantitiesBySaleId(sale.id);
      // نفس المنتج ممكن يبقى في أكتر من سطر (سعر مختلف/ضمان مختلف): بنجمّع
      // السطور في صف واحد وإلا الكمية المباعة تتحسب من أول سطر بس وتقل المتاحة.
      const grouped = new Map<string, ReturnedItem>();
      for (const item of sale.items) {
        const alreadyReturned = returnedQuantities[item.productId] ?? 0;
        const existing = grouped.get(item.productId);
        const batches = [
          ...(existing?.batches ?? []),
          ...(item.batches ?? []),
        ].reduce<NonNullable<ReturnedItem['batches']>>((acc, batch) => {
          const same = acc.find((b) => b.batchId === batch.batchId);
          if (same) same.qtyFromBatch += batch.qtyFromBatch;
          else acc.push({ ...batch });
          return acc;
        }, []);
        grouped.set(item.productId, {
          productId: item.productId,
          name: item.name,
          soldQty: (existing?.soldQty ?? 0) + item.qty,
          availableQty: Math.max(0, (existing?.soldQty ?? 0) + item.qty - alreadyReturned),
          // السعر الصافي بعد خصومات الفاتورة — الاسترداد لا يكون أكبر مما دفع العميل
          price: calculateNetUnitPriceForProduct(sale, item.productId),
          returnQty: 0,
          reason: '',
          batches,
        });
      }
      const mappedItems = Array.from(grouped.values());
      setFoundSale(sale);
      setSaleSnapshot(buildReturnSnapshot(sale, getReturnsBySaleId(sale.id)));
      setReturnItems(mappedItems);
      if (mappedItems.every((item) => item.availableQty === 0)) {
        toast({
          title: 'الفاتورة مسترجعة بالكامل',
          description: 'تم استرجاع كل الكميات في هذه الفاتورة من قبل',
        });
      }
    } else {
      setNotFound(true);
    }
  }, [toast]);

  // Read initial invoice from route state/query and trigger search
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const initialSaleId = location.state?.saleId ?? params.get('saleId');
    const initialInvoice = location.state?.invoiceNumber || params.get('invoice');
    if (initialSaleId !== null && initialSaleId !== undefined) {
      setInvoiceSearch(initialSaleId);
      const timer = setTimeout(() => { handleSearchFor(initialSaleId, true); }, 0);
      return () => clearTimeout(timer);
    } else if (initialInvoice) {
      setInvoiceSearch(initialInvoice);
      const timer = setTimeout(() => { handleSearchFor(initialInvoice); }, 0);
      return () => clearTimeout(timer);
    }
  }, [location.state, location.search, handleSearchFor]);

  // FIX: single handleSearch — no more duplicate
  const handleSearch = () => handleSearchFor(invoiceSearch);

  const updateItem = (idx: number, key: 'returnQty' | 'reason', value: string | number) => {
    // الكميات قطع مش أوزان: كسر زي 1.5 كان بيعدي ويرجع نص قطعة للمخزون.
    const normalized = key === 'returnQty'
      ? Math.floor(Math.max(0, Number(value) || 0))
      : value;
    setReturnItems(items => items.map((item, i) => i === idx ? { ...item, [key]: normalized } : item));
  };

  // إعادة قراءة الفاتورة والمرتجعات من التخزين وقت التنفيذ (مش وقت البحث):
  // تبويب تاني ممكن يكون سجّل مرتجع أو ألغى الفاتورة، واللقطة القديمة كانت
  // بتخلي الاسترداد يتكرر.
  const loadFreshReturnState = (saleId: string): { sale: Sale; returns: StoredReturnRecord[] } | { error: string } => {
    const freshSale = getActiveSales().find((sale) => sale.id === saleId);
    if (!freshSale) {
      return { error: 'الفاتورة لم تعد موجودة في السجل — أعد البحث' };
    }
    const freshReturns = getReturnsBySaleId(saleId);
    if (saleSnapshot && saleSnapshot.saleId === saleId) {
      const diff = diffReturnSnapshot(saleSnapshot, freshSale, freshReturns);
      if (diff.changed) {
        return { error: describeReturnSnapshotChange(diff.reasons) };
      }
    }
    return { sale: freshSale, returns: freshReturns };
  };

  const abortStaleReturn = (saleId: string, message: string) => {
    toast({ title: 'الفاتورة اتغيرت', description: message, variant: 'destructive' });
    // تحديث الشاشة بالبيانات الجديدة بدل ما الكاشير يفضل شايف لقطة قديمة
    setInvoiceSearch(saleId);
    handleSearchFor(saleId, true);
  };

  const handleReturn = async () => {
    const itemsToReturn = returnItems.filter(i => i.returnQty > 0);
    if (itemsToReturn.length === 0) {
      toast({ title: 'خطأ', description: 'حدد كمية مرتجعة لمنتج واحد على الأقل', variant: 'destructive' });
      return;
    }
    if (!foundSale) {
      toast({ title: 'خطأ', description: 'لم يتم العثور على الفاتورة', variant: 'destructive' });
      return;
    }
    const reasonError = returnReasonError(itemsToReturn);
    if (reasonError) {
      toast({ title: 'خطأ', description: reasonError, variant: 'destructive' });
      return;
    }
    const saleId = foundSale.id;

    try {
      await withLockAsync(`gx_returns_lock_${saleId}`, async () => {
        const fresh = loadFreshReturnState(saleId);
        if ('error' in fresh) {
          abortStaleReturn(saleId, fresh.error);
          return;
        }
        const sale = fresh.sale;
        const existingReturns = fresh.returns;
        const returnedQuantities = getReturnedQuantitiesBySaleId(saleId);
        const inventoryProducts = getAllInventoryProducts();
        const inventoryById = Object.fromEntries(inventoryProducts.map((product) => [product.id, product]));
        const currentProductQuantities = Object.fromEntries(inventoryProducts.map((product) => [product.id, product.quantity]));

        for (const item of itemsToReturn) {
          if (!Number.isInteger(item.returnQty)) {
            toast({ title: 'خطأ', description: `كمية "${item.name}" يجب أن تكون عددًا صحيحًا`, variant: 'destructive' });
            return;
          }
          const soldQty = soldQtyForProduct(sale, item.productId);
          const remainingQty = Math.max(0, soldQty - (returnedQuantities[item.productId] ?? 0));
          if (item.returnQty > remainingQty) {
            toast({ title: 'خطأ', description: `كمية ${item.name} المتاحة للإرجاع هي ${remainingQty} فقط`, variant: 'destructive' });
            return;
          }
          if (!inventoryById[item.productId]) {
            toast({ title: 'خطأ', description: `المنتج "${item.name}" لم يعد موجودًا في المخزون`, variant: 'destructive' });
            return;
          }
        }

        const reason = itemsToReturn
          .map((item) => item.reason.trim() ? `${item.name}: ${item.reason.trim()}` : `${item.name}: إرجاع جزئي بدون سبب مسجل`)
          .join(' | ') || 'مرتجع مبيعات';

        // Fraud guard: fetch existing returns before calling processReturn
        const { returnRecord, stockMovements, auditEntries } = processReturn(
          sale,
          itemsToReturn.map((item) => ({ productId: item.productId, qty: item.returnQty })),
          reason,
          user?.id || 'system',
          currentProductQuantities,
          existingReturns
        );

        const returnNumber = reserveNextReturnNumber();
        // الاسترداد يُسجَّل في الخزنة قبل أي تعديل على المخزون أو الفاتورة: لو فشل
        // تسجيله نوقف العملية بالكامل بدل ما نرجّع بضاعة ونحذف فاتورة بدون فلوس.
        try {
          await recordSaleRefund(sale, returnRecord.totalRefund);
        } catch (err) {
          console.error('Failed to post return refund to wallet', err);
          toast({ title: 'خطأ', description: 'تعذر تسجيل مبلغ الاسترداد في الخزنة — لم يتم تنفيذ المرتجع ولم يتغير أي شيء', variant: 'destructive' });
          return;
        }

        // توزيع الاسترجاع على الدفعات مع خصم ما رُجع سابقًا (وإلا تضخم آخر دفعة)
        const alreadyReturnedMap = calculateAlreadyReturnedQty(sale.id, existingReturns);
        itemsToReturn.forEach(item => {
          if (item.batches && item.batches.length > 0) {
            planBatchRestoration(item.batches, alreadyReturnedMap.get(item.productId) ?? 0, item.returnQty)
              .forEach(entry => restoreBatchQty(entry.batchId, entry.amount));
          }
        });

        saveMovements(stockMovements);
        saveAuditEntries(auditEntries);
        stockMovements.forEach((movement) => updateProductQuantity(movement.productId, movement.newQuantity));

        const savedReturn = addReturnRecord({
          returnNumber,
          originalInvoiceNumber: sale.invoiceNumber,
          originalSaleId: sale.id,
          date: returnDate,
          items: itemsToReturn.map(i => ({ productId: i.productId, name: i.name, qty: i.returnQty, price: i.price, reason: i.reason })),
          totalRefund: returnRecord.totalRefund,
          reason,
          processedBy: user?.id || 'system',
        });

        // إرجاع كل الكميات من النموذج الجزئي = إرجاع كامل: الفاتورة تُعلَّم كمرتجعة
        // وتبقى في السجل بدل حذفها حتى لا تتغير تقارير الفترات السابقة.
        const fullyReturned = isFullReturn(
          sale,
          calculateAlreadyReturnedQty(sale.id, existingReturns),
          itemsToReturn.map((item) => ({ productId: item.productId, qty: item.returnQty })),
        );
        if (fullyReturned) {
          const { returnedSale, auditEntry: deleteAudit } = markInvoiceReturned(sale, savedReturn.id, user?.id || 'system');
          saveSale(returnedSale);
          saveAuditEntries([deleteAudit]);
        }

        toast({
          title: fullyReturned ? '✅ تم إرجاع الفاتورة بالكامل' : '✅ تم تسجيل المرتجع',
          description: `إجمالي الاسترداد: ${returnRecord.totalRefund.toLocaleString()} ج.م`,
        });
        setFoundSale(null);
        setSaleSnapshot(null);
        setReturnItems([]);
        setInvoiceSearch('');
        // NEW: refresh history after adding
        refreshHistory();
      });
    } catch (err) {
      toast({
        title: 'خطأ',
        description: err instanceof Error ? err.message : 'تعذر تنفيذ المرتجع',
        variant: 'destructive',
      });
    }
  };

  const handleFullReturn = async () => {
    if (!foundSale) return;
    const ok = await confirm({
      title: 'إرجاع الفاتورة بالكامل',
      message: 'هل أنت متأكد من رغبتك في إرجاع الفاتورة كاملة؟ سيتم إرجاع جميع القطع للمخزون وتسجيل الفاتورة كمرتجعة (تبقى في السجل ولا تُحذف).',
      confirmLabel: 'تأكيد الإرجاع الكامل',
      danger: true
    });
    if (!ok) return;

    const fullyReturnedItems = returnItems.map(item => ({
      ...item,
      returnQty: item.availableQty,
      reason: 'إرجاع كامل للفاتورة'
    })).filter(item => item.returnQty > 0);

    if (fullyReturnedItems.length === 0) {
      toast({ title: 'تنبيه', description: 'جميع عناصر هذه الفاتورة تم استرجاعها مسبقاً' });
      return;
    }

    const saleId = foundSale.id;

    try {
      await withLockAsync(`gx_returns_lock_${saleId}`, async () => {
        const fresh = loadFreshReturnState(saleId);
        if ('error' in fresh) {
          abortStaleReturn(saleId, fresh.error);
          return;
        }
        const sale = fresh.sale;
        const existingReturnsForFull = fresh.returns;

        const inventoryProducts = getAllInventoryProducts();
        const currentProductQuantities = Object.fromEntries(inventoryProducts.map((product) => [product.id, product.quantity]));

        const { returnRecord, stockMovements, auditEntries: returnAuditEntries } = processReturn(
          sale,
          fullyReturnedItems.map((item) => ({ productId: item.productId, qty: item.returnQty })),
          'إرجاع كامل للفاتورة',
          user?.id || 'system',
          currentProductQuantities,
          existingReturnsForFull
        );

        const returnNumber = reserveNextReturnNumber();
        try {
          await recordSaleRefund(sale, returnRecord.totalRefund);
        } catch (err) {
          console.error('Failed to post return refund to wallet', err);
          toast({ title: 'خطأ', description: 'تعذر تسجيل مبلغ الاسترداد في الخزنة — لم يتم تنفيذ المرتجع ولم يتغير أي شيء', variant: 'destructive' });
          return;
        }

        const alreadyReturnedFull = calculateAlreadyReturnedQty(sale.id, existingReturnsForFull);
        fullyReturnedItems.forEach(item => {
          if (item.batches && item.batches.length > 0) {
            planBatchRestoration(item.batches, alreadyReturnedFull.get(item.productId) ?? 0, item.returnQty)
              .forEach(entry => restoreBatchQty(entry.batchId, entry.amount));
          }
        });

        const savedFullReturn = addReturnRecord({
          returnNumber,
          originalInvoiceNumber: sale.invoiceNumber,
          originalSaleId: sale.id,
          date: returnDate,
          items: fullyReturnedItems.map(i => ({ productId: i.productId, name: i.name, qty: i.returnQty, price: i.price, reason: i.reason })),
          totalRefund: returnRecord.totalRefund,
          reason: 'إرجاع كامل للفاتورة',
          processedBy: user?.id || 'system',
        });

        const { returnedSale, auditEntry: deleteAudit } = markInvoiceReturned(sale, savedFullReturn.id, user?.id || 'system');
        saveSale(returnedSale);
        saveMovements(stockMovements);
        saveAuditEntries([...returnAuditEntries, deleteAudit]);
        stockMovements.forEach((movement) => updateProductQuantity(movement.productId, movement.newQuantity));

        toast({ title: '✅ تم الإرجاع بالكامل', description: 'تم إرجاع المخزون وتسجيل الفاتورة كمرتجعة بنجاح.' });
        setFoundSale(null);
        setSaleSnapshot(null);
        setReturnItems([]);
        setInvoiceSearch('');
        // NEW: refresh history after adding
        refreshHistory();
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'حدث خطأ غير متوقع';
      toast({ title: 'خطأ', description: msg, variant: 'destructive' });
    }
  };

  // NEW: filter history by date
  const filteredHistory = returnHistory.filter(r => {
    if (historyFilter === 'all') return true;
    const today = toLocalDateKey(new Date());
    if (historyFilter === 'today') return (r.date ?? r.createdAt ?? '').startsWith(today);
    if (historyFilter === 'week') {
      const weekAgo = toLocalDateKey(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
      return (r.date ?? r.createdAt ?? '') >= weekAgo;
    }
    return true;
  });

  const todayTotal = returnHistory
    .filter(r => (r.date ?? r.createdAt ?? '').startsWith(toLocalDateKey(new Date())))
    .reduce((sum, r) => sum + (r.totalRefund ?? 0), 0);

  const todayCount = returnHistory.filter(r =>
    (r.date ?? r.createdAt ?? '').startsWith(toLocalDateKey(new Date()))
  ).length;

  return (
    <div className="space-y-5 animate-fade-in" dir="rtl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/20">
          <RotateCcw className="h-5 w-5 text-rose-600 dark:text-rose-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">المرتجعات</h1>
          <p className="text-xs text-muted-foreground">ابحث برقم الفاتورة أو راجع سجل المرتجعات</p>
        </div>
      </div>

      {/* NEW: today summary cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/20 bg-rose-50 dark:bg-rose-500/10 p-3 flex items-center justify-between">
          <div>
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">مرتجعات اليوم</p>
            <p className="text-xl font-bold text-rose-700 dark:text-rose-300">{todayCount}</p>
          </div>
          <RotateCcw className="h-7 w-7 text-rose-300" />
        </div>
        <div className="rounded-xl border border-amber-200 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-500/10 p-3 flex items-center justify-between">
          <div>
            <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">إجمالي الاسترداد اليوم</p>
            <p className="text-xl font-bold text-amber-700 dark:text-amber-300">{todayTotal.toLocaleString()} ج.م</p>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            value={invoiceSearch}
            onChange={e => setInvoiceSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="أدخل رقم الفاتورة..."
            className={`${IC} pr-9`}
          />
        </div>
        <button
          onClick={handleSearch}
          className="rounded-xl flex items-center justify-center min-w-[80px] min-h-[44px] bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all shadow-md active:scale-95"
        >
          بحث
        </button>
      </div>

      {ambiguousInvoice && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 dark:bg-red-500/10 p-4">
          <p className="text-sm text-red-700 dark:text-red-400">رقم الفاتورة مكرر؛ افتح الفاتورة المحددة من سجل المبيعات أو ابحث بمعرّف البيع.</p>
        </div>
      )}
      {/* Not found */}
      {notFound && (
        <div className="flex items-center gap-3 rounded-2xl border border-red-200 dark:border-red-500/20 bg-red-50 dark:bg-red-500/10 p-4">
          <AlertCircle className="h-5 w-5 text-red-500 shrink-0" />
          <p className="text-sm text-red-700 dark:text-red-400">لم يتم العثور على فاتورة بهذا الرقم</p>
        </div>
      )}

      {/* Found Sale */}
      {foundSale && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between flex-wrap gap-2">
              <div>
                <p className="font-bold text-foreground text-lg">{foundSale.invoiceNumber}</p>
                <p className="text-sm text-muted-foreground">{new Date(foundSale.date).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
              </div>
              <div className="text-left">
                <p className="text-xs text-muted-foreground">إجمالي الفاتورة</p>
                <p className="text-lg font-bold text-primary">{foundSale.total.toLocaleString()} ج.م</p>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">تاريخ الإرجاع</label>
            <input type="date" value={returnDate} onChange={e => setReturnDate(e.target.value)} className={IC} />
          </div>

          <p className="text-sm font-semibold text-foreground">اختر المنتجات المرتجعة:</p>

          <div className="space-y-3">
            {returnItems.map((item, i) => (
              <div key={item.productId} className="rounded-2xl border border-border bg-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-foreground">{item.name}</p>
                    <p className="text-xs text-muted-foreground">المباع: {item.soldQty} — المتاح للإرجاع: {item.availableQty} — سعر الوحدة: {item.price.toLocaleString()} ج.م</p>
                  </div>
                  {item.returnQty > 0 && (
                    <span className="rounded-full bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 px-2 py-0.5 text-xs font-bold">
                      استرداد: {(item.returnQty * item.price).toLocaleString()} ج.م
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">كمية الإرجاع</label>
                    <input
                      type="number" min={0} max={item.availableQty} value={item.returnQty}
                      onChange={e => updateItem(i, 'returnQty', Math.max(0, Math.min(item.availableQty, +e.target.value)))}
                      className={IC} disabled={item.availableQty === 0}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">سبب الإرجاع</label>
                    <input value={item.reason} maxLength={RETURN_REASON_MAX} onChange={e => updateItem(i, 'reason', e.target.value)} placeholder="مثال: عيب مصنعي" className={IC} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {returnItems.some(i => i.returnQty > 0) && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-500/20 bg-rose-50 dark:bg-rose-500/10 p-4 flex justify-between items-center">
              <div>
                <p className="text-sm font-semibold text-foreground">{returnItems.filter(i => i.returnQty > 0).length} منتج مرتجع</p>
                <p className="text-xs text-muted-foreground">سيتم إرجاع المنتجات للمخزن تلقائياً</p>
              </div>
              <p className="text-xl font-extrabold text-rose-700">
                {returnItems.reduce((s, i) => s + i.returnQty * i.price, 0).toLocaleString()} ج.م
              </p>
            </div>
          )}

          <div className="flex gap-3">
            <button onClick={handleReturn} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-semibold text-white hover:bg-rose-500 transition-all shadow-md">
              <Check className="h-4 w-4" /> تأكيد الإرجاع الجزئي
            </button>
            <button onClick={handleFullReturn} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-semibold text-white hover:bg-rose-500 transition-all shadow-md">
              <RotateCcw className="h-4 w-4" /> إرجاع كامل للفاتورة
            </button>
            <button onClick={() => { setFoundSale(null); setReturnItems([]); setInvoiceSearch(''); }} className="rounded-xl flex items-center justify-center border border-border py-3 px-5 text-sm font-medium min-h-[48px] hover:bg-muted transition-colors active:scale-95">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* NEW: Returns History Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <button
          onClick={() => setShowHistory(h => !h)}
          className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/40 transition-colors"
        >
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-semibold text-foreground">سجل المرتجعات</span>
            <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full">{returnHistory.length}</span>
          </div>
          {showHistory ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
        </button>

        {showHistory && (
          <>
            {/* Filter tabs */}
            <div className="flex gap-1 px-4 pb-3 border-b border-border">
              {(['today', 'week', 'all'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setHistoryFilter(f)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${historyFilter === f ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
                >
                  {f === 'today' ? 'اليوم' : f === 'week' ? 'الأسبوع' : 'الكل'}
                </button>
              ))}
            </div>

            {filteredHistory.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-8">لا توجد مرتجعات في هذه الفترة</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[600px]">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground text-xs">رقم المرتجع</th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground text-xs">رقم الفاتورة</th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground text-xs">التاريخ</th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground text-xs">المنتجات</th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground text-xs">السبب</th>
                      <th className="px-4 py-2.5 text-left font-medium text-muted-foreground text-xs">المبلغ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.map(record => (
                      <tr key={record.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{record.returnNumber}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{record.originalInvoiceNumber}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {new Date(record.date ?? record.createdAt ?? '').toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' })}
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-0.5">
                            {record.items.map((item, i) => (
                              <p key={i} className="text-xs text-foreground">{item.qty}× {item.name}</p>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground max-w-[150px] truncate">{record.reason ?? '—'}</td>
                        <td className="px-4 py-3 text-left font-semibold text-rose-600 dark:text-rose-400 text-sm">
                          {(record.totalRefund ?? 0).toLocaleString()} ج.م
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/30 border-t border-border">
                      <td colSpan={5} className="px-4 py-2 text-xs font-semibold text-foreground text-right">
                        الإجمالي ({filteredHistory.length} مرتجع)
                      </td>
                      <td className="px-4 py-2 text-left font-bold text-rose-600 dark:text-rose-400">
                        {filteredHistory.reduce((s, r) => s + (r.totalRefund ?? 0), 0).toLocaleString()} ج.م
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
