import { useState, useRef, useMemo, useEffect } from 'react';
import { generateId as genId } from '@/lib/idGenerator';
import { FileText, Plus, X, Check, Search, Trash2, ChevronLeft, AlertCircle, RotateCcw } from 'lucide-react';
import {
    getPurchaseInvoices, addPurchaseInvoice, applyPayment, deletePurchaseInvoice, getTotalUnpaid, consumePurchaseWalletWarnings,
    type PurchaseInvoice, type PurchaseInvoiceItem, type InvoiceStatus, type PaymentMethod,
} from '@/data/purchaseInvoicesData';
import { getSuppliers, getTotalOwedToSuppliers } from '@/data/suppliersData';
import { getAllInventoryProducts } from '@/repositories/productRepository';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirm } from '@/components/confirm/confirmContext';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from '@/domain/money';
import { PURCHASE_TEXT_LIMITS, purchaseInvoiceTextError } from '@/domain/purchaseInvoiceText';
import { toLocalDateKey } from '@/domain/dateKeys';
import {
    createPurchaseReturn, consumePurchaseReturnWalletWarnings, getReturnableQuantity,
} from '@/data/purchaseReturnsData';

const IC = 'w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all';
const fmt = (n: number) => n.toLocaleString('ar-EG');

const STATUS_LABELS: Record<InvoiceStatus, string> = { draft: 'مسودة', confirmed: 'مؤكدة', partial: 'جزئي', paid: 'مدفوعة' };
const STATUS_COLORS: Record<InvoiceStatus, string> = { draft: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400', confirmed: 'bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400', partial: 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400', paid: 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' };
const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
    { value: 'cash', label: 'نقدي' }, { value: 'card', label: 'بطاقة' },
    { value: 'wallet', label: 'محفظة' }, { value: 'bank', label: 'بنك' }, { value: 'credit', label: 'آجل' },
];

const emptyItem = (): PurchaseInvoiceItem => ({
    id: genId('item'),
    productName: '', category: '', quantity: 1, unitPrice: 0, totalPrice: 0, notes: '',
});

export default function PurchaseInvoicesPage() {
    const { toast } = useToast();
    const { user } = useAuth();
    const { confirm } = useConfirm();
    const [invoices, setInvoices] = useState<PurchaseInvoice[]>(() => getPurchaseInvoices());
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<InvoiceStatus | 'all'>('all');
    const [step, setStep] = useState(0);
    const [payDialog, setPayDialog] = useState<PurchaseInvoice | null>(null);
    const [payAmount, setPayAmount] = useState(0);
    const [review, setReview] = useState<{ items: PurchaseInvoiceItem[]; totalAmount: number } | null>(null);
    const returnBusy = useRef(false);
    const returnRequestId = useRef('');
    const [returnSaving, setReturnSaving] = useState(false);
    const [returnDialog, setReturnDialog] = useState<PurchaseInvoice | null>(null);
    const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});

    const suppliers = getSuppliers();
    const unpaidPurchaseInvoices = getTotalUnpaid();
    const supplierLedgerBalance = getTotalOwedToSuppliers();
    const [wForm, setWForm] = useState({
        supplierName: '', supplierId: '', invoiceDate: toLocalDateKey(new Date()),
        paymentMethod: 'cash' as PaymentMethod, paidAmount: 0, notes: '',
    });
    const [wItems, setWItems] = useState<PurchaseInvoiceItem[]>([emptyItem()]);
    const totalAmount = wItems.reduce((s, i) => s + i.totalPrice, 0);
    const refresh = () => setInvoices(getPurchaseInvoices());
    useEffect(() => {
        const update = () => {
            const current = getPurchaseInvoices();
            setInvoices(current);
            setPayDialog(previous => previous ? current.find(invoice => invoice.id === previous.id) ?? null : null);
        };
        const onStorage = (event: StorageEvent) => { if (event.key === null || event.key === 'gx_purchase_invoices' || event.key === 'gx_purchase_returns') update(); };
        const onLocal = (event: Event) => {
            const key = (event as CustomEvent<{ key: string | null }>).detail?.key;
            if (key === null || key === 'gx_purchase_invoices' || key === 'gx_purchase_returns') update();
        };
        window.addEventListener('storage', onStorage);
        window.addEventListener('local-storage', onLocal);
        return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('local-storage', onLocal); };
    }, []);

    const filtered = useMemo(() => invoices
        .filter(i => statusFilter === 'all' || i.status === statusFilter)
        .filter(i => i.invoiceNumber.includes(search) || i.supplierName.includes(search))
        .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate)),
        [invoices, search, statusFilter]);

    const inventoryProducts = useMemo(
        () => getAllInventoryProducts().sort((a, b) => a.name.localeCompare(b.name, 'ar')),
        [],
    );
    const linkItemToProduct = (idx: number, productId: string) => {
        const product = inventoryProducts.find(p => p.id === productId);
        setWItems(items => items.map((it, i) => {
            if (i !== idx) return it;
            if (!product) return { ...it, productId: undefined };
            return { ...it, productId: product.id, productName: product.name, unitPrice: product.costPrice > 0 ? product.costPrice : it.unitPrice, totalPrice: (product.costPrice > 0 ? product.costPrice : it.unitPrice) * it.quantity };
        }));
    };
    const updateItem = (idx: number, field: keyof PurchaseInvoiceItem, val: string | number) => {
        setWItems(items => items.map((it, i) => {
            if (i !== idx) return it;
            const u = { ...it, [field]: val };
            if (field === 'quantity' || field === 'unitPrice') {
                u.totalPrice = Number(field === 'quantity' ? val : u.quantity) * Number(field === 'unitPrice' ? val : u.unitPrice);
            }
            return u;
        }));
    };

    const validateItems = () => {
        // الصفوف الفاضية تماماً (بدون اسم منتج وبدون سعر) تتجاهل بدل ما تعطّل الخطوة التالية.
        const meaningfulItems = wItems.filter(item =>
            item.productName.trim() ||
            item.category?.trim() ||
            item.notes?.trim() ||
            item.unitPrice > 0 ||
            item.totalPrice > 0
        );

        if (meaningfulItems.length === 0) {
            return { ok: false as const, message: 'أضف بند شراء واحد على الأقل' };
        }

        for (const item of meaningfulItems) {
            if (!item.productName.trim()) {
                return { ok: false as const, message: 'اسم المنتج مطلوب لكل بند شراء' };
            }
            if (!Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isInteger(item.quantity) || item.quantity > MAX_ITEM_QUANTITY) {
                return { ok: false as const, message: `الكمية غير صالحة في البند "${item.productName}" — لازم تكون رقم صحيح من 1 إلى ${MAX_ITEM_QUANTITY.toLocaleString('en-US')}` };
            }
            if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0 || item.unitPrice > MAX_MONEY_AMOUNT) {
                return { ok: false as const, message: `سعر الوحدة غير صالح في البند "${item.productName}" — الحد الأقصى ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م` };
            }
            if (item.quantity * item.unitPrice > MAX_MONEY_AMOUNT) {
                return { ok: false as const, message: `إجمالي البند "${item.productName}" أكبر من الحد المسموح (${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م)` };
            }
        }

        const items = meaningfulItems.map(item => ({
            ...item,
            productName: item.productName.trim(),
            category: item.productId ? item.category?.trim() : (item.category?.trim() || 'خدمة/مصروف'),
            totalPrice: item.quantity * item.unitPrice,
        }));
        const computedTotal = items.reduce((sum, item) => sum + item.totalPrice, 0);

        if (computedTotal <= 0) {
            return { ok: false as const, message: 'إجمالي الفاتورة يجب أن يكون أكبر من صفر' };
        }
        if (computedTotal > MAX_MONEY_AMOUNT) {
            return { ok: false as const, message: `إجمالي الفاتورة أكبر من الحد المسموح (${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م)` };
        }

        return { ok: true as const, items, totalAmount: computedTotal };
    };

    const validateStep = (stepNumber: number) => {
        if (stepNumber === 1 && !wForm.supplierName.trim()) {
            toast({ title: 'خطأ', description: 'اسم المورد مطلوب', variant: 'destructive' });
            return false;
        }

        if (stepNumber === 1) {
            const headerError = purchaseInvoiceTextError(wForm, []);
            if (headerError) {
                toast({ title: 'خطأ', description: headerError, variant: 'destructive' });
                return false;
            }
        }

        if (stepNumber >= 2) {
            const itemValidation = validateItems();
            if (!itemValidation.ok) {
                toast({ title: 'خطأ', description: itemValidation.message, variant: 'destructive' });
                return false;
            }

            const textError = purchaseInvoiceTextError(wForm, wItems);
            if (textError) {
                toast({ title: 'خطأ', description: textError, variant: 'destructive' });
                return false;
            }

            if (stepNumber === 3 && (wForm.paidAmount < 0 || wForm.paidAmount > itemValidation.totalAmount)) {
                toast({ title: 'خطأ', description: 'المبلغ المدفوع يجب أن يكون بين صفر وإجمالي الفاتورة', variant: 'destructive' });
                return false;
            }
        }

        return true;
    };

    const saveInvoice = (reviewData: { items: PurchaseInvoiceItem[]; totalAmount: number }) => {
        const { items, totalAmount } = reviewData;
        try {
            addPurchaseInvoice({
                ...wForm,
                paidAmount: Math.min(wForm.paidAmount, totalAmount),
                totalAmount,
                items,
                createdBy: user?.fullName ?? 'system',
            });
        } catch (err) {
            toast({ title: 'لم تُحفظ الفاتورة', description: err instanceof Error ? err.message : 'حدث خطأ', variant: 'destructive' });
            return;
        }
        consumePurchaseWalletWarnings().forEach((warning) =>
            toast({ title: '⚠️ ملاحظة على الخزنة', description: warning, variant: 'destructive' }),
        );
        // ترحيل دفعة الفاتورة على الخزنة يتم داخل addPurchaseInvoice نفسها —
        // استدعاؤه هنا كمان كان بيخصم المبلغ مرتين من الصندوق.
        toast({ title: '✅ تمت إضافة الفاتورة' });
        setReview(null);
        setStep(0);
        setWForm({ supplierName: '', supplierId: '', invoiceDate: toLocalDateKey(new Date()), paymentMethod: 'cash', paidAmount: 0, notes: '' });
        setWItems([emptyItem()]);
        refresh();
    };

    const handleSubmit = () => {
        if (!validateStep(3)) return;

        const itemValidation = validateItems();
        if (!itemValidation.ok) {
            toast({ title: 'خطأ', description: itemValidation.message, variant: 'destructive' });
            return;
        }
        setReview({ items: itemValidation.items, totalAmount: itemValidation.totalAmount });
    };

    const handlePay = () => {
        if (!payDialog) return;
        if (!Number.isFinite(payAmount) || payAmount <= 0) {
            toast({ title: 'خطأ', description: 'أدخل مبلغ أكبر من صفر', variant: 'destructive' });
            return;
        }
        if (payAmount > payDialog.remaining + 0.01) {
            toast({ title: 'خطأ', description: `المبلغ أكبر من المتبقي (${fmt(payDialog.remaining)} ج.م)`, variant: 'destructive' });
            return;
        }
        // applyPayment بترحّل الدفعة على الخزنة بنفسها — أي ترحيل إضافي هنا
        // كان بيخصم مبلغ الدفعة مرتين من الصندوق.
        try {
            applyPayment(payDialog.id, payAmount);
        } catch (err) {
            toast({ title: 'لم تُسجل الدفعة', description: err instanceof Error ? err.message : 'حدث خطأ', variant: 'destructive' });
            return;
        }
        consumePurchaseWalletWarnings().forEach((warning) =>
            toast({ title: '⚠️ ملاحظة على الخزنة', description: warning, variant: 'destructive' }),
        );
        toast({ title: '✅ تم تسجيل الدفعة', description: `${fmt(payAmount)} ج.م` });
        setPayDialog(null); setPayAmount(0); refresh();
    };

    const handlePurchaseReturn = async () => {
        if (!returnDialog || returnBusy.current) return;
        returnBusy.current = true;
        setReturnSaving(true);
        try {
            const record = await createPurchaseReturn({
                purchaseInvoiceId: returnDialog.id,
                requestId: returnRequestId.current,
                items: Object.entries(returnQuantities).map(([purchaseItemId, quantity]) => ({ purchaseItemId, quantity })),
                createdBy: user?.fullName ?? 'system',
            });
            consumePurchaseReturnWalletWarnings().forEach((warning) =>
                toast({ title: '⚠️ ملاحظة على الخزنة', description: warning, variant: 'destructive' }),
            );
            toast({
                title: '✅ تم تسجيل مرتجع الشراء',
                description: `${record.returnNumber} — ${fmt(record.totalAmount)} ج.م${record.cashRefund > 0 ? ` (رد نقدي ${fmt(record.cashRefund)} ج.م)` : ' (تخفيض من دين المورد)'}`,
            });
            setReturnDialog(null);
            setReturnQuantities({});
            refresh();
        } catch (err) {
            toast({ title: 'لم يُسجل المرتجع', description: err instanceof Error ? err.message : 'حدث خطأ', variant: 'destructive' });
        } finally { returnBusy.current = false; setReturnSaving(false); }
    };

    return (
        <div className="space-y-5 animate-fade-in" dir="rtl">
            <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/20"><FileText className="h-5 w-5 text-sky-600 dark:text-sky-400" /></div>
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">فواتير الشراء</h1>
                        <p className="text-xs text-muted-foreground">المتبقي على فواتير الشراء: <span className="text-red-600 font-bold">{fmt(unpaidPurchaseInvoices)} ج.م</span></p>
                        <p className="text-[11px] text-muted-foreground">رصيد دفتر الموردين (يشمل الأرصدة الافتتاحية): <span className="font-bold">{fmt(supplierLedgerBalance)} ج.م</span></p>
                    </div>
                </div>
                <button onClick={() => setStep(1)} className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 shadow-sm">
                    <Plus className="h-4 w-4" /> فاتورة جديدة
                </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(['all', 'confirmed', 'partial', 'paid'] as const).map(s => (
                    <div key={s} onClick={() => setStatusFilter(s)} className="rounded-2xl border border-border bg-card p-4 cursor-pointer hover:border-primary/30 transition-all">
                        <p className="text-xs text-muted-foreground">{s === 'all' ? 'الكل' : STATUS_LABELS[s]}</p>
                        <p className="text-xl font-bold mt-1">{s === 'all' ? invoices.length : invoices.filter(i => i.status === s).length}</p>
                    </div>
                ))}
            </div>

            <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[180px]">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <input value={search} onChange={e => setSearch(e.target.value)} placeholder="بحث..." className={`${IC} pr-9`} />
                </div>
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as InvoiceStatus | 'all')} className="rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none">
                    <option value="all">كل الحالات</option>
                    {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-soft">
                <table className="w-full text-sm">
                    <thead><tr className="border-b border-border bg-muted/30">
                        {['الفاتورة', 'المورد', 'التاريخ', 'الإجمالي', 'مدفوع', 'متبقي', 'الحالة', ''].map(h => (
                            <th key={h} className="px-3 py-3 text-right text-xs font-semibold text-muted-foreground">{h}</th>
                        ))}
                    </tr></thead>
                    <tbody>
                        {filtered.length === 0 ? (
                            <tr><td colSpan={8} className="py-12 text-center text-muted-foreground">لا توجد فواتير</td></tr>
                        ) : filtered.map((inv, i) => (
                            <tr key={inv.id} className={`border-b border-border/50 hover:bg-muted/20 ${i % 2 !== 0 ? 'bg-muted/10' : ''}`}>
                                <td className="px-3 py-2.5 font-mono text-xs font-semibold">{inv.invoiceNumber}</td>
                                <td className="px-3 py-2.5 text-xs font-semibold">{inv.supplierName}</td>
                                <td className="px-3 py-2.5 text-xs text-muted-foreground">{inv.invoiceDate}</td>
                                <td className="px-3 py-2.5 text-xs font-bold">{fmt(inv.totalAmount)}</td>
                                <td className="px-3 py-2.5 text-xs text-emerald-600">{fmt(inv.paidAmount)}</td>
                                <td className="px-3 py-2.5 text-xs text-red-600 font-bold">{fmt(inv.remaining)}</td>
                                <td className="px-3 py-2.5">
                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_COLORS[inv.status]}`}>{STATUS_LABELS[inv.status]}</span>
                                </td>
                                <td className="px-3 py-2.5">
                                    <div className="flex gap-1">
                                        <button
                                            disabled={returnSaving} onClick={() => { returnRequestId.current = crypto.randomUUID(); setReturnDialog(inv); setReturnQuantities({}); }}
                                            className="rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 px-2 py-1 text-[10px] font-bold text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20"
                                        >
                                            <RotateCcw className="inline h-3 w-3 ml-1" />مرتجع
                                        </button>
                                        {inv.status !== 'paid' && (
                                            <button onClick={() => { setPayDialog(inv); setPayAmount(0); }} className="rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20">دفع</button>
                                        )}
                                        <button onClick={async () => { const ok = await confirm({ title: 'حذف فاتورة', message: `هل أنت متأكد من حذف الفاتورة "${inv.invoiceNumber}"؟`, confirmLabel: 'حذف', danger: true }); if (ok) { try { deletePurchaseInvoice(inv.id); refresh(); } catch (err) { toast({ title: 'لم تُحذف الفاتورة', description: err instanceof Error ? err.message : 'حدث خطأ', variant: 'destructive' }); } } }} className="rounded-lg p-1.5 bg-red-50 dark:bg-red-500/10 text-destructive hover:bg-red-100 dark:hover:bg-red-500/20"><Trash2 className="h-3 w-3" /></button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Wizard */}
            {step > 0 && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm overflow-y-auto py-6" onClick={() => setStep(0)}>
                    <div className="w-full max-w-lg mx-4 rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-5 animate-scale-in" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold">فاتورة جديدة — {step}/3</h2>
                            <button onClick={() => setStep(0)} className="rounded-lg p-1.5 hover:bg-muted"><X className="h-5 w-5" /></button>
                        </div>
                        <div className="flex gap-1.5">
                            {[1, 2, 3].map(s => <div key={s} className={`h-1.5 flex-1 rounded-full ${s <= step ? 'bg-primary' : 'bg-muted'}`} />)}
                        </div>

                        {step === 1 && (
                            <div className="space-y-3">
                                <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">المورد *</label>
                                    {suppliers.length > 0 ? (
                                        <select value={wForm.supplierId} onChange={e => { const s = suppliers.find(s => s.id === e.target.value); setWForm(f => ({ ...f, supplierId: e.target.value, supplierName: s?.name ?? '' })); }} className={IC}>
                                            <option value="">-- اختر مورد --</option>
                                            {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                        </select>
                                    ) : (
                                        <input value={wForm.supplierName} onChange={e => setWForm(f => ({ ...f, supplierName: e.target.value }))} placeholder="اسم المورد" maxLength={PURCHASE_TEXT_LIMITS.supplierName} className={IC} />
                                    )}
                                </div>
                                <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">التاريخ</label><input type="date" value={wForm.invoiceDate} onChange={e => setWForm(f => ({ ...f, invoiceDate: e.target.value }))} className={IC} /></div>
                                <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">ملاحظات</label><input value={wForm.notes} onChange={e => setWForm(f => ({ ...f, notes: e.target.value }))} maxLength={PURCHASE_TEXT_LIMITS.invoiceNotes} className={IC} /></div>
                            </div>
                        )}

                        {step === 2 && (
                            <div className="space-y-3">
                                <div className="overflow-x-auto rounded-xl border border-border">
                                    <table className="w-full text-xs">
                                        <thead><tr className="bg-muted/30">{['المنتج', 'الكمية', 'السعر', 'الإجمالي'].map(h => <th key={h} className="px-2 py-2 text-right font-semibold text-muted-foreground">{h}</th>)}</tr></thead>
                                        <tbody>
                                            {wItems.map((item, idx) => (
                                                <tr key={item.id} className="border-t border-border/50">
                                                    <td className="p-1">
                                                        <input aria-label={'اسم المنتج في البند ' + (idx + 1)} value={item.productName} maxLength={PURCHASE_TEXT_LIMITS.productName} onChange={e => { updateItem(idx, 'productName', e.target.value); setWItems(items => items.map((it, i) => i === idx ? { ...it, productId: undefined } : it)); }} className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs focus:outline-none" />
                                                        <select aria-label={'ربط بند ' + (idx + 1) + ' بصنف مخزّن'} value={item.productId ?? ''} onChange={e => linkItemToProduct(idx, e.target.value)} className="mt-1 w-full rounded-lg border border-dashed border-sky-300 bg-sky-50/50 px-2 py-1 text-[10px] text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">
                                                            <option value="">اختر صنفاً مخزنياً (اختياري)</option>
                                                            {inventoryProducts.map(p => <option key={p.id} value={p.id}>{p.name} (متاح {p.quantity})</option>)}
                                                        </select>
                                                        <p className={`mt-1 text-[10px] font-semibold ${item.productId ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                                                            {item.productId
                                                                ? 'صنف مخزني — سيزيد المخزون عند الحفظ'
                                                                : 'بند حر / خدمة أو مصروف — لا يزيد المخزون'}
                                                        </p>
                                                    </td>
                                                    <td className="p-1 w-16"><input aria-label={'الكمية في البند ' + (idx + 1)} type="number" min={1} value={item.quantity} onChange={e => updateItem(idx, 'quantity', +e.target.value)} className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-center focus:outline-none" /></td>
                                                    <td className="p-1 w-24"><input aria-label={'السعر في البند ' + (idx + 1)} type="number" min={0} value={item.unitPrice} onChange={e => updateItem(idx, 'unitPrice', +e.target.value)} className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-center focus:outline-none" /></td>
                                                    <td className="p-1 w-20 text-center font-semibold text-emerald-600">{fmt(item.totalPrice)}</td>
                                                    <td className="p-1 w-8">
                                                        <button type="button" title="حذف البند" aria-label={'حذف البند ' + (idx + 1)} disabled={wItems.length === 1}
                                                            onClick={() => setWItems(items => items.length === 1 ? items : items.filter((_, i) => i !== idx))}
                                                            className="rounded-lg p-1.5 text-destructive hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-30">
                                                            <Trash2 className="h-3 w-3" />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot><tr className="border-t border-border bg-muted/20"><td colSpan={4} className="px-3 py-2 text-xs font-bold text-muted-foreground">الإجمالي</td><td className="px-3 py-2 font-extrabold">{fmt(totalAmount)}</td></tr></tfoot>
                                    </table>
                                </div>
                                <button onClick={() => setWItems(i => [...i, emptyItem()])} className="w-full rounded-xl border-2 border-dashed border-primary/30 py-2 text-sm font-semibold text-primary hover:bg-primary/5">+ بند جديد</button>
                            </div>
                        )}

                        {step === 3 && (
                            <div className="space-y-3">
                                <div className="rounded-xl border border-border bg-muted/20 p-4 flex justify-between"><span>إجمالي الفاتورة</span><span className="font-bold">{fmt(totalAmount)} ج.م</span></div>
                                <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">طريقة الدفع</label>
                                    <select value={wForm.paymentMethod} onChange={e => setWForm(f => ({ ...f, paymentMethod: e.target.value as PaymentMethod }))} className={IC}>
                                        {PAYMENT_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                                    </select>
                                </div>
                                <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">المبلغ المدفوع الآن</label>
                                    <input type="number" min={0} max={totalAmount} value={wForm.paidAmount} onChange={e => setWForm(f => ({ ...f, paidAmount: +e.target.value }))} className={IC} />
                                    <p className="mt-1 text-xs text-muted-foreground">المتبقي: <span className="font-bold text-rose-600">{fmt(totalAmount - wForm.paidAmount)} ج.م</span></p>
                                </div>
                            </div>
                        )}

                        <div className="flex gap-2">
                            {step > 1 && <button onClick={() => setStep(s => s - 1)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted">السابق</button>}
                            {step < 3 ? (
                                <button
                                    onClick={() => {
                                        if (validateStep(step)) setStep(s => s + 1);
                                    }}
                                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground"
                                >
                                    التالي <ChevronLeft className="h-4 w-4" />
                                </button>
                            ) : (
                                <button onClick={handleSubmit} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"><Check className="h-4 w-4" /> حفظ</button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {review && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm overflow-y-auto py-6" role="dialog" aria-modal="true" aria-labelledby="purchase-review-title">
                    <div className="w-full max-w-lg mx-4 rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4 animate-scale-in">
                        <div className="flex items-start gap-3">
                            <div className="rounded-xl bg-amber-100 p-2 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"><AlertCircle className="h-5 w-5" /></div>
                            <div>
                                <h2 id="purchase-review-title" className="text-lg font-bold">مراجعة أثر المخزون قبل الحفظ</h2>
                                <p className="mt-1 text-xs text-muted-foreground">راجع نوع كل بند. كل البنود تدخل إجمالي الفاتورة ودين المورد؛ نوع البند فقط هو الذي يحدد هل تزيد كمية المخزون.</p>
                            </div>
                        </div>
                        <div className="space-y-2 rounded-xl border border-border p-3">
                            {review.items.map((item, idx) => (
                                <div key={item.id} className="flex items-start justify-between gap-3 border-b border-border/60 pb-2 last:border-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold">{idx + 1}. {item.productName}</p>
                                        <p className={`text-xs font-semibold ${item.productId ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                                            {item.productId ? 'صنف مخزني — سيزيد المخزون' : 'بند حر / خدمة أو مصروف — لا يزيد المخزون'}
                                        </p>
                                    </div>
                                    <span className="shrink-0 text-xs font-bold">{fmt(item.totalPrice)} ج.م</span>
                                </div>
                            ))}
                            <div className="flex justify-between border-t border-border pt-2 text-sm font-extrabold">
                                <span>إجمالي الفاتورة</span><span>{fmt(review.totalAmount)} ج.م</span>
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => saveInvoice(review)} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"><Check className="h-4 w-4" /> تأكيد وحفظ الفاتورة</button>
                            <button onClick={() => setReview(null)} className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-muted">العودة للتعديل</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Pay Dialog */}
            {payDialog && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setPayDialog(null)}>
                    <div className="w-full max-w-sm mx-4 rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4 animate-scale-in" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold">تسجيل دفعة</h2>
                            <button onClick={() => setPayDialog(null)} className="rounded-lg p-1.5 hover:bg-muted"><X className="h-5 w-5" /></button>
                        </div>
                        <p className="text-sm">{payDialog.invoiceNumber} • متبقي: <span className="font-bold text-rose-600">{fmt(payDialog.remaining)} ج.م</span></p>
                        <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">المبلغ (ج.م)</label>
                            <input type="number" min={0} value={payAmount} onChange={e => setPayAmount(+e.target.value)} className={IC} />
                            {payAmount > payDialog.remaining && <p className="mt-1 text-xs text-amber-600 flex items-center gap-1"><AlertCircle className="h-3 w-3" />يتجاوز المبلغ المتبقي</p>}
                        </div>
                        <div className="flex gap-2">
                            <button onClick={handlePay} disabled={payAmount <= 0 || payAmount > payDialog.remaining} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"><Check className="h-4 w-4" /> تأكيد</button>
                            <button onClick={() => setPayDialog(null)} className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-muted">إلغاء</button>
                        </div>
                    </div>
                </div>
            )}

            {returnDialog && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm overflow-y-auto py-6" onClick={() => { if (!returnBusy.current) setReturnDialog(null); }}>
                    <div role="dialog" aria-modal="true" aria-labelledby="purchase-return-title" className="w-full max-w-2xl mx-4 rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4 animate-scale-in" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 id="purchase-return-title" className="text-lg font-bold">مرتجع شراء — {returnDialog.invoiceNumber}</h2>
                                <p className="text-xs text-muted-foreground">اختر من الكمية المتبقية في دفعات هذه الفاتورة فقط</p>
                            </div>
                            <button aria-label="إغلاق مرتجع الشراء" disabled={returnSaving} onClick={() => { if (!returnBusy.current) setReturnDialog(null); }} className="rounded-lg p-1.5 hover:bg-muted"><X className="h-5 w-5" /></button>
                        </div>
                        <div className="overflow-x-auto rounded-xl border border-border">
                            <table className="w-full text-xs">
                                <thead><tr className="bg-muted/30"><th className="px-3 py-2 text-right">البند</th><th className="px-3 py-2 text-right">سعر الوحدة</th><th className="px-3 py-2 text-right">المتاح للإرجاع</th><th className="px-3 py-2 text-right">الكمية</th></tr></thead>
                                <tbody>
                                    {returnDialog.items.map((item) => {
                                        const available = getReturnableQuantity(item);
                                        return (
                                            <tr key={item.id} className="border-t border-border/50">
                                                <td className="px-3 py-2 font-semibold">{item.productName}</td>
                                                <td className="px-3 py-2">{fmt(item.unitPrice)} ج.م</td>
                                                <td className="px-3 py-2">
                                                    {available > 0 ? <span className="text-emerald-600">{available}</span> : <span className="text-muted-foreground">غير متاح — بند غير مربوط/مستهلك</span>}
                                                </td>
                                                <td className="px-3 py-2 w-28">
                                                    <input aria-label={`كمية مرتجع ${item.productName}`} type="number" min={0} max={available} step={1} disabled={returnSaving || available === 0} value={returnQuantities[item.id] ?? 0} onChange={e => setReturnQuantities(current => ({ ...current, [item.id]: Math.min(available, Math.max(0, Math.floor(Number(e.target.value) || 0))) }))} className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-center focus:outline-none disabled:opacity-50" />
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <p className="text-xs text-muted-foreground">يُخفَّض دين المورد أولًا. وإذا كان هناك مبلغ مدفوع نقدًا زائد عن الدين، يُرد للصندوق؛ الدفعات غير النقدية الزائدة تحتاج تسوية خارجية يدوية.</p>
                        <div className="flex gap-2">
                            <button onClick={handlePurchaseReturn} disabled={returnSaving || !Object.values(returnQuantities).some(quantity => quantity > 0)} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed"><RotateCcw className="h-4 w-4" /> تأكيد المرتجع</button>
                            <button disabled={returnSaving} onClick={() => { if (!returnBusy.current) setReturnDialog(null); }} className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-muted">إلغاء</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
