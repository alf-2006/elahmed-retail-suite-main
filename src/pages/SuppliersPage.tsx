import { useState, useMemo } from 'react';
import { Truck, Plus, X, Check, Search, Trash2, Pencil, Phone, MapPin, DollarSign, AlertCircle, Download } from 'lucide-react';
import { exportToExcel, SUPPLIER_COLUMNS, prepareSuppliersForExport } from '@/services/excelService';
import { getSuppliers, addSupplier, updateSupplier, deleteSupplier, getTotalOwedToSuppliers, supplierBalanceError, type Supplier } from '@/data/suppliersData';
import { recordSupplierPayment, type SupplierPaymentResult } from '@/data/purchaseInvoicesData';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { recordDefaultWalletMovement } from '@/data/walletsData';
import { validateCustomerPhone } from '@/domain/customerContact';
import { SUPPLIER_TEXT_LIMITS, supplierTextError } from '@/domain/supplierProfile';
import { MAX_MONEY_AMOUNT } from '@/domain/money';

const IC = 'w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all';
const fmt = (n: number) => n.toLocaleString('ar-EG');

const emptyForm = { name: '', phone: '', address: '', balance: 0, notes: '' };

export default function SuppliersPage() {
    const { toast } = useToast();
    const { user } = useAuth();
    const [suppliers, setSuppliers] = useState<Supplier[]>(() => getSuppliers());
    const [search, setSearch] = useState('');
    const [showForm, setShowForm] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [showPayDialog, setShowPayDialog] = useState<Supplier | null>(null);
    const [payAmount, setPayAmount] = useState(0);
    const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null); // #20

    const refresh = () => setSuppliers(getSuppliers());

    const filtered = useMemo(() =>
        suppliers.filter(s => s.name.includes(search) || (s.phone ?? '').includes(search)),
        [suppliers, search]);

    const totalOwed = getTotalOwedToSuppliers();

    const handleSubmit = () => {
        if (!form.name.trim()) { toast({ title: 'خطأ', description: 'اسم المورد مطلوب', variant: 'destructive' }); return; }
        const phoneError = validateCustomerPhone(form.phone);
        if (phoneError) { toast({ title: 'خطأ', description: phoneError, variant: 'destructive' }); return; }
        const textError = supplierTextError(form);
        if (textError) { toast({ title: 'خطأ', description: textError, variant: 'destructive' }); return; }
        const balanceError = supplierBalanceError(Number(form.balance));
        if (balanceError) { toast({ title: 'خطأ', description: balanceError, variant: 'destructive' }); return; }
        try {
            if (editId) {
                updateSupplier(editId, form);
                toast({ title: '✅ تم التعديل' });
            } else {
                addSupplier(form);
                toast({ title: '✅ تمت الإضافة', description: form.name });
            }
        } catch (err) {
            toast({ title: 'خطأ', description: err instanceof Error ? err.message : 'تعذر حفظ المورد', variant: 'destructive' });
            return;
        }
        setForm(emptyForm); setEditId(null); setShowForm(false); refresh();
    };

    const startEdit = (s: Supplier) => {
        setForm({ name: s.name, phone: s.phone ?? '', address: s.address ?? '', balance: s.balance, notes: s.notes ?? '' });
        setEditId(s.id); setShowForm(true);
    };

    const handlePay = () => {
        if (!showPayDialog) return;
        if (!Number.isFinite(payAmount) || payAmount <= 0) {
            toast({ title: 'خطأ', description: 'أدخل مبلغ أكبر من صفر', variant: 'destructive' });
            return;
        }
        if (payAmount > MAX_MONEY_AMOUNT) {
            toast({ title: 'خطأ', description: `الحد الأقصى للمبلغ ${MAX_MONEY_AMOUNT.toLocaleString('en-US')} ج.م`, variant: 'destructive' });
            return;
        }
        if (payAmount > showPayDialog.balance + 0.01) {
            toast({
                title: 'خطأ',
                description: `المبلغ أكبر من المستحق على المورد (${fmt(showPayDialog.balance)} ج.م)`,
                variant: 'destructive',
            });
            return;
        }
        let result: SupplierPaymentResult;
        try {
            result = recordSupplierPayment({ supplierId: showPayDialog.id, supplierName: showPayDialog.name, amount: payAmount, createdBy: user?.fullName ?? 'system' });
        } catch (err) {
            toast({ title: 'خطأ', description: err instanceof Error ? err.message : 'تعذر تسجيل الدفعة', variant: 'destructive' });
            return;
        }
        recordDefaultWalletMovement(
            'withdrawal',
            payAmount,
            `سداد للمورد ${showPayDialog.name}`,
            result.walletReference,
            'purchase_payment',
        ).catch((err) => console.error('Failed to post supplier payment to wallet', err));
        const parts = [`${fmt(payAmount)} ج.م`];
        if (result.allocatedToInvoices > 0) parts.push(`منها ${fmt(result.allocatedToInvoices)} على ${result.allocations.length} فاتورة شراء`);
        if (result.openingBalancePaid > 0) parts.push(`و${fmt(result.openingBalancePaid)} رصيد افتتاحي`);
        toast({ title: '✅ تم تسجيل الدفعة', description: parts.join(' • ') });
        setShowPayDialog(null); setPayAmount(0); refresh();
    };

    return (
        <div className="space-y-5 animate-fade-in" dir="rtl">
            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-100 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/20">
                        <Truck className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">الموردون</h1>
                        <p className="text-xs text-muted-foreground">{suppliers.length} مورد • رصيد دفتر الموردين: <span className="text-red-600 font-bold">{fmt(totalOwed)} ج.م</span></p>
                        <p className="text-[11px] text-muted-foreground">يشمل الأرصدة الافتتاحية والمتبقي على فواتير الشراء</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                <button onClick={() => { setForm(emptyForm); setEditId(null); setShowForm(true); }}
                    className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all shadow-sm">
                    <Plus className="h-4 w-4" /> إضافة مورد
                </button>
                <button onClick={() => exportToExcel({ data: prepareSuppliersForExport(suppliers), columns: SUPPLIER_COLUMNS, fileName: 'الموردون' })}
                    className="flex items-center gap-2 rounded-xl border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-all shadow-sm">
                    <Download className="h-4 w-4" /> تصدير Excel
                </button>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl border border-border bg-card p-4">
                    <p className="text-xs text-muted-foreground">إجمالي الموردين</p>
                    <p className="text-2xl font-bold text-foreground mt-1">{suppliers.length}</p>
                </div>
                <div className="rounded-2xl border border-red-200 dark:border-red-500/20 bg-red-50 dark:bg-red-900/10 p-4">
                    <p className="text-xs text-red-600 dark:text-red-400">رصيد دفتر الموردين (يشمل الافتتاحي)</p>
                    <p className="text-2xl font-bold text-red-700 dark:text-red-400 mt-1">{fmt(totalOwed)} ج.م</p>
                </div>
                <div className="rounded-2xl border border-border bg-card p-4">
                    <p className="text-xs text-muted-foreground">موردون بديون</p>
                    <p className="text-2xl font-bold text-foreground mt-1">{suppliers.filter(s => s.balance > 0).length}</p>
                </div>
            </div>

            {/* Search */}
            <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="بحث بالاسم أو الهاتف..." className={`${IC} pr-9`} />
            </div>

            {/* List */}
            <div className="space-y-3">
                {filtered.length === 0 ? (
                    <div className="rounded-2xl border border-border bg-card p-12 text-center text-muted-foreground">لا يوجد موردون</div>
                ) : filtered.map(s => (
                    <div key={s.id} className="rounded-2xl border border-border bg-card p-4 flex items-center justify-between gap-3 hover:border-primary/30 transition-all">
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                                <p className="font-bold text-foreground">{s.name}</p>
                                {s.balance > 0 && (
                                    <span className="flex items-center gap-0.5 rounded-full bg-red-100 dark:bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:text-red-400">
                                        <AlertCircle className="h-3 w-3" /> {fmt(s.balance)} ج.م
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                                {s.phone && <span className="flex items-center gap-1 text-xs text-muted-foreground"><Phone className="h-3 w-3" />{s.phone}</span>}
                                {s.address && <span className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{s.address}</span>}
                            </div>
                            {s.notes && <p className="mt-1 text-xs text-muted-foreground">{s.notes}</p>}
                        </div>
                        <div className="flex gap-2 shrink-0">
                            {s.balance > 0 && (
                                <button onClick={() => { setShowPayDialog(s); setPayAmount(0); }}
                                    className="flex items-center gap-1 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors">
                                    <DollarSign className="h-3.5 w-3.5" /> دفع
                                </button>
                            )}
                            <button onClick={() => startEdit(s)} className="rounded-xl p-2 bg-primary/10 hover:bg-primary/20 text-primary transition-colors"><Pencil className="h-3.5 w-3.5" /></button>
                            <button onClick={() => setDeleteTarget(s)}
                                className="rounded-xl p-2 bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 text-destructive transition-colors"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                    </div>
                ))}
            </div>

            {/* Form Modal */}
            {showForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowForm(false)}>
                    <div className="w-full max-w-md mx-4 rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4 animate-scale-in" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold">{editId ? 'تعديل مورد' : 'إضافة مورد'}</h2>
                            <button onClick={() => setShowForm(false)} className="rounded-lg p-1.5 hover:bg-muted"><X className="h-5 w-5" /></button>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="col-span-2"><label className="mb-1 block text-xs font-semibold text-muted-foreground">اسم المورد *</label><input value={form.name} maxLength={SUPPLIER_TEXT_LIMITS.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className={IC} /></div>
                            <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">الهاتف</label><input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} className={IC} /></div>
                            <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">الرصيد المبدئي</label><input type="number" min={0} max={MAX_MONEY_AMOUNT} value={form.balance} onChange={e => setForm(f => ({ ...f, balance: +e.target.value }))} className={IC} /></div>
                            <div className="col-span-2"><label className="mb-1 block text-xs font-semibold text-muted-foreground">العنوان</label><input value={form.address} maxLength={SUPPLIER_TEXT_LIMITS.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} className={IC} /></div>
                            <div className="col-span-2"><label className="mb-1 block text-xs font-semibold text-muted-foreground">ملاحظات</label><textarea rows={2} value={form.notes} maxLength={SUPPLIER_TEXT_LIMITS.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className={`${IC} resize-none`} /></div>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={handleSubmit} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
                                <Check className="h-4 w-4" /> {editId ? 'حفظ' : 'إضافة'}
                            </button>
                            <button onClick={() => setShowForm(false)} className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-muted">إلغاء</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Pay Dialog */}
            {showPayDialog && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setShowPayDialog(null)}>
                    <div className="w-full max-w-sm mx-4 rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-4 animate-scale-in" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold">تسجيل دفعة للمورد</h2>
                            <button onClick={() => setShowPayDialog(null)} className="rounded-lg p-1.5 hover:bg-muted"><X className="h-5 w-5" /></button>
                        </div>
                        <p className="text-sm text-muted-foreground">{showPayDialog.name} • رصيد دفتر المورد: <span className="font-bold text-red-600">{fmt(showPayDialog.balance)} ج.م</span></p>
                        <div><label className="mb-1 block text-xs font-semibold text-muted-foreground">المبلغ المدفوع (ج.م)</label>
                            <input type="number" min={0} max={MAX_MONEY_AMOUNT} value={payAmount} onChange={e => setPayAmount(+e.target.value)} className={IC} /></div>
                        <div className="flex gap-2">
                            <button onClick={handlePay} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500">
                                <Check className="h-4 w-4" /> تأكيد الدفع
                            </button>
                            <button onClick={() => setShowPayDialog(null)} className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-muted">إلغاء</button>
                        </div>
                    </div>
                </div>
            )}

            {/* ─── Confirm Delete Dialog (#20) ─── */}
            {deleteTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm px-4" onClick={() => setDeleteTarget(null)}>
                    <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl animate-scale-in" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-3 mb-4">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 dark:bg-red-500/15">
                                <Trash2 className="h-5 w-5 text-red-600" />
                            </div>
                            <div>
                                <h3 className="font-bold text-foreground">تأكيد حذف المورد</h3>
                                <p className="text-xs text-muted-foreground">هذا الإجراء لا يمكن التراجع عنه</p>
                            </div>
                        </div>
                        <p className="text-sm text-foreground mb-1">هل تريد حذف المورد:</p>
                        <p className="text-sm font-bold text-foreground mb-1">«{deleteTarget.name}»</p>
                        {deleteTarget.balance > 0 && (
                            <p className="text-xs text-red-600 font-semibold mb-3">⚠️ هذا المورد عليه {fmt(deleteTarget.balance)} ج.م مستحقة!</p>
                        )}
                        <div className="flex gap-2 mt-4">
                            <button onClick={() => {
                                try {
                                    deleteSupplier(deleteTarget.id);
                                    toast({ title: '🗑️ تم الحذف', description: deleteTarget.name });
                                    setDeleteTarget(null);
                                    refresh();
                                } catch (err) {
                                    toast({ title: '❌ لا يمكن الحذف', description: err instanceof Error ? err.message : 'حدث خطأ', variant: 'destructive' });
                                }
                            }}
                                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 py-2.5 text-sm font-bold text-white transition-all">
                                <Trash2 className="h-4 w-4" /> نعم، احذف
                            </button>
                            <button onClick={() => setDeleteTarget(null)}
                                className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-muted transition-colors">
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
