// ============================================================
// Customers Page — Customer management with add/edit/delete
// ============================================================

import { useState, useMemo } from 'react';
import { Users, Plus, Search, Pencil, Trash2, Phone, MapPin, Save, MessageSquare, Download, Wallet } from 'lucide-react';
import { exportToExcel, CUSTOMER_COLUMNS, prepareCustomersForExport } from '@/services/excelService';
import {
    getCustomers, addCustomer, updateCustomer, deleteCustomer,
    type Customer,
} from '@/data/customersData';
import { getContracts } from '@/data/installmentsData';
import { addCustomerDebtPayment, getCustomerDebts } from '@/data/customerDebtData';
import { sameCustomerPhone, validateCustomerPhone } from '@/domain/customerContact';
import { useConfirm } from '@/components/confirm/confirmContext';
import { useToast } from '@/hooks/use-toast';
import { CUSTOMER_PROFILE_LIMITS, customerEmailError, customerProfileTextError } from '@/domain/customerProfileText';
import { AccessibleModal } from '@/components/AccessibleModal';

// ─── Customer Form Modal ──────────────────────────────────────

function CustomerModal({
    customer,
    onClose,
    onSave,
}: {
    customer?: Customer;
    onClose: () => void;
    onSave: () => void;
}) {
    const isEdit = !!customer;
    const [form, setForm] = useState({
        name: customer?.name ?? '',
        phone: customer?.phone ?? '',
        address: customer?.address ?? '',
        email: customer?.email ?? '',
        notes: customer?.notes ?? '',
    });
    const [error, setError] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const name = form.name.trim();
        const phone = form.phone.trim();
        if (!name) { setError('الاسم مطلوب'); return; }

        const textError = customerProfileTextError({ name, address: form.address, email: form.email, notes: form.notes });
        if (textError) { setError(textError); return; }
        const emailError = customerEmailError(form.email);
        if (emailError) { setError(emailError); return; }

        const phoneError = validateCustomerPhone(phone);
        if (phoneError) { setError(phoneError); return; }

        if (phone) {
            const duplicate = getCustomers().find((item) =>
                item.id !== customer?.id && !item.deletedAt
                && sameCustomerPhone(item.phone, phone));
            if (duplicate) { setError(`رقم الهاتف مسجّل بالفعل عند العميل «${duplicate.name}»`); return; }
        }

        const payload = { ...form, name, phone };
        try {
            if (isEdit && customer) {
                updateCustomer(customer.id, payload);
            } else {
                addCustomer(payload);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات العميل');
            return;
        }
        onSave();
        onClose();
    };

    const f = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setForm(prev => ({ ...prev, [k]: e.target.value }));
        if (error) setError('');
    };

    return (
        <AccessibleModal
            title={isEdit ? 'تعديل عميل' : 'إضافة عميل جديد'}
            onClose={onClose}
            className="max-w-md rounded-3xl"
            dir="rtl"
        >
                <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
                    {error && <p className="text-sm text-destructive font-medium">{error}</p>}

                    <div>
                        <label className="block text-xs font-bold text-muted-foreground mb-1.5">الاسم *</label>
                        <input data-validation="text-only" maxLength={CUSTOMER_PROFILE_LIMITS.name.max} value={form.name} onChange={f('name')} placeholder="اسم العميل"
                            className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50" />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-muted-foreground mb-1.5">رقم الهاتف</label>
                            <input data-validation="phone" value={form.phone} onChange={f('phone')} placeholder="01xxxxxxxxx" type="tel"
                                className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-muted-foreground mb-1.5">البريد الإلكتروني</label>
                            <input maxLength={CUSTOMER_PROFILE_LIMITS.email.max} value={form.email} onChange={f('email')} placeholder="example@mail.com" type="email"
                                className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50" />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-muted-foreground mb-1.5">العنوان</label>
                        <input data-validation="text-only" maxLength={CUSTOMER_PROFILE_LIMITS.address.max} value={form.address} onChange={f('address')} placeholder="عنوان العميل"
                            className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50" />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-muted-foreground mb-1.5">ملاحظات</label>
                        <textarea maxLength={CUSTOMER_PROFILE_LIMITS.notes.max} value={form.notes} onChange={f('notes')} placeholder="أي ملاحظات..." rows={2}
                            className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 resize-none" />
                    </div>

                    <div className="flex gap-2 pt-2">
                        <button type="submit"
                            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-colors">
                            <Save className="h-4 w-4" />
                            {isEdit ? 'حفظ التعديلات' : 'إضافة العميل'}
                        </button>
                        <button type="button" onClick={onClose}
                            className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted transition-colors">
                            إلغاء
                        </button>
                    </div>
                </form>
        </AccessibleModal>
    );
}

// ─── Main Page ───────────────────────────────────────────────

export default function CustomersPage() {
    const [customers, setCustomers] = useState(getCustomers);
    const [search, setSearch] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [editTarget, setEditTarget] = useState<Customer | undefined>();
    const [debts, setDebts] = useState(getCustomerDebts);
    const { confirm } = useConfirm();
    const { toast } = useToast();

    const refresh = () => { setCustomers(getCustomers()); setDebts(getCustomerDebts()); };

    const collectDebt = (customer: Customer) => {
        const openDebt = debts.find((debt) => debt.customerId === customer.id && debt.status === 'open');
        if (!openDebt) {
            toast({ title: 'لا يوجد دين مفتوح', description: `لا توجد مديونية مفتوحة على ${customer.name}.` });
            return;
        }
        const raw = window.prompt(`المتبقي على ${customer.name}: ${openDebt.remaining} ج.م\nأدخل مبلغ الدفعة:`);
        if (raw === null) return;
        try {
            addCustomerDebtPayment(openDebt.id, Number(raw), 'تحصيل من صفحة العملاء');
            refresh();
            toast({ title: 'تم تسجيل الدفعة', description: `الفاتورة ${openDebt.invoiceNumber} — المتبقي ${Math.max(0, openDebt.remaining - Number(raw))} ج.م` });
        } catch (error) {
            toast({ title: 'تعذر تسجيل الدفعة', description: error instanceof Error ? error.message : 'بيانات الدفعة غير صالحة', variant: 'destructive' });
        }
    };

    const filtered = useMemo(() =>
        customers.filter(c =>
            c.name.toLowerCase().includes(search.toLowerCase()) ||
            c.phone?.includes(search) ||
            c.address?.toLowerCase().includes(search.toLowerCase())
        ), [customers, search]);

    const handleEdit = (c: Customer) => { setEditTarget(c); setShowModal(true); };
    const handleAdd = () => { setEditTarget(undefined); setShowModal(true); };
    const handleDelete = async (c: Customer) => {
        // Check if customer has active contracts
        const contracts = getContracts();
        const activeContracts = contracts.filter(ct =>
            (ct.customerId === c.id || ct.customerName === c.name) && (ct.status === 'active' || ct.status === 'overdue')
        );
        if (activeContracts.length > 0) {
            await confirm({
                title: 'لا يمكن الحذف',
                message: `العميل "${c.name}" لديه ${activeContracts.length} عقد تقسيط نشط. قم بإنهاء العقود أولاً.`,
                confirmLabel: 'حسناً',
                danger: false
            });
            return;
        }
        const ok = await confirm({ title: 'حذف عميل', message: `هل أنت متأكد من حذف العميل "${c.name}"؟`, confirmLabel: 'حذف', danger: true });
        if (ok) {
            try {
                deleteCustomer(c.id);
                refresh();
            } catch (err) {
                toast({ title: 'لا يمكن حذف العميل', description: err instanceof Error ? err.message : 'حدث خطأ غير متوقع', variant: 'destructive' });
            }
        }
    };

    return (
        <div className="space-y-6 max-w-5xl mx-auto">

            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-black text-foreground flex items-center gap-2">
                        <Users className="h-6 w-6 text-primary" /> إدارة العملاء
                    </h1>
                    <p className="text-sm text-muted-foreground mt-1">{customers.length} عميل مسجل</p>
                </div>
                <div className="flex items-center gap-2">
                <button onClick={handleAdd}
                    className="flex items-center gap-2 rounded-2xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-colors shadow-lg">
                    <Plus className="h-4 w-4" /> إضافة عميل
                </button>
                <button onClick={() => exportToExcel({ data: prepareCustomersForExport(customers), columns: CUSTOMER_COLUMNS, fileName: 'العملاء' })}
                    className="flex items-center gap-2 rounded-2xl border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-5 py-2.5 text-sm font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-all shadow-sm">
                    <Download className="h-4 w-4" /> تصدير Excel
                </button>
                </div>
            </div>

            {/* Search */}
            <div className="relative">
                <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <input value={search} onChange={e => setSearch(e.target.value)}
                    placeholder="ابحث بالاسم أو رقم الهاتف أو العنوان..."
                    className="w-full rounded-2xl border border-border bg-card pr-10 pl-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 shadow-sm" />
            </div>

            {/* Customers Grid */}
            {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                    <Users className="h-16 w-16 opacity-20 mb-4" />
                    <p className="text-lg font-bold">{search ? 'لا توجد نتائج' : 'لا يوجد عملاء'}</p>
                    <p className="text-sm mt-1">{search ? 'جرب بحثاً مختلفاً' : 'ابدأ بإضافة أول عميل'}</p>
                </div>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {filtered.map(c => (
                        <div key={c.id}
                            className="group relative rounded-2xl border border-border bg-card p-5 hover:border-primary/30 hover:shadow-lg transition-all duration-200">

                            {/* Avatar + Name */}
                            <div className="flex items-start gap-3 mb-3">
                                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary text-lg font-black shrink-0">
                                    {c.name.charAt(0)}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-extrabold text-foreground truncate">{c.name}</p>
                                    <p className="text-[10px] text-muted-foreground">
                                        {new Date(c.createdAt).toLocaleDateString('ar-EG')}
                                    </p>
                                </div>
                            </div>

                            {/* Details */}
                            <div className="space-y-1.5 mb-4">
                                {c.phone && (
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                        <Phone className="h-3.5 w-3.5 text-primary/60 shrink-0" />
                                        <span dir="ltr">{c.phone}</span>
                                    </div>
                                )}
                                {c.address && (
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                        <MapPin className="h-3.5 w-3.5 text-primary/60 shrink-0" />
                                        <span className="truncate">{c.address}</span>
                                    </div>
                                )}
                                {c.notes && (
                                    <div className="flex items-start gap-2 text-xs text-muted-foreground">
                                        <MessageSquare className="h-3.5 w-3.5 text-primary/60 shrink-0 mt-0.5" />
                                        <span className="line-clamp-2">{c.notes}</span>
                                    </div>
                                )}
                                {debts.filter((debt) => debt.customerId === c.id && debt.status === 'open').map((debt) => (
                                    <div key={debt.id} className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 px-2.5 py-2 text-xs">
                                        <span className="font-bold text-amber-700 dark:text-amber-300">دين مفتوح: {debt.remaining.toLocaleString('ar-EG')} ج.م</span>
                                        <button onClick={() => collectDebt(c)} className="flex items-center gap-1 rounded-md bg-amber-600 px-2 py-1 font-bold text-white hover:bg-amber-700"><Wallet className="h-3 w-3" /> تحصيل</button>
                                    </div>
                                ))}
                            </div>

                            {/* Actions */}
                            <div className="flex gap-2">
                                <button onClick={() => handleEdit(c)}
                                    className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-border py-2 text-xs font-bold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                                    <Pencil className="h-3.5 w-3.5" /> تعديل
                                </button>
                                <button onClick={() => handleDelete(c)}
                                    className="flex items-center justify-center rounded-xl border border-border p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-colors">
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Modal */}
            {showModal && (
                <CustomerModal
                    customer={editTarget}
                    onClose={() => setShowModal(false)}
                    onSave={refresh}
                />
            )}
        </div>
    );
}
