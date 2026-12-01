import { useState, useEffect } from 'react';
import { Users, Plus, Phone, Trash2, X, Save, Pencil, Scale } from 'lucide-react';
import { useConfirm } from '@/components/confirm/confirmContext';
import { useToast } from '@/hooks/use-toast';
import { balanceAmountError, MAX_MONEY_AMOUNT } from '@/domain/money';
import { partnerProfileError, PARTNER_TEXT_LIMITS } from '@/domain/partnerProfile';
import {
  partnerBalanceAdjustmentError,
  partnerDeletionError,
  partnerDuplicateError,
} from '@/domain/partnerGuards';
import { useOptionalAuth } from '@/contexts/AuthContext';
import { createAuditEntry } from '@/domain/audit';
import { saveAuditEntry } from '@/repositories/auditRepository';

// ======================================================
// GX GLEAMEX — Partners Page
// ======================================================

const PARTNERS_KEY = 'gx_partners';

interface Partner {
  id: string;
  name: string;
  phone: string;
  type: 'supplier' | 'distributor' | 'agent';
  balance: number;
  notes: string;
  createdAt: string;
}

function getPartners(): Partner[] {
  try {
    const stored = JSON.parse(localStorage.getItem(PARTNERS_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    // Legacy records may miss balance/type/phone — normalise so rendering never crashes.
    return stored.map((p: Partial<Partner>) => ({
      id: p.id ?? crypto.randomUUID(),
      name: String(p.name ?? '').trim().slice(0, PARTNER_TEXT_LIMITS.name),
      phone: String(p.phone ?? '').trim().slice(0, 25),
      type: p.type ?? 'supplier',
      balance: Number.isFinite(p.balance) ? (p.balance as number) : 0,
      notes: String(p.notes ?? '').slice(0, PARTNER_TEXT_LIMITS.notes),
      createdAt: p.createdAt ?? new Date().toISOString(),
    }));
  } catch { return []; }
}

function savePartners(partners: Partner[]): void {
  localStorage.setItem(PARTNERS_KEY, JSON.stringify(partners));
}

export default function PartnersPage() {
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const auth = useOptionalAuth();
  const user = auth?.user;
  const [partners, setPartners] = useState<Partner[]>([]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', type: 'supplier' as Partner['type'], notes: '', balance: 0 });
  const [editId, setEditId] = useState<string | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<Partner | null>(null);
  const [adjustValue, setAdjustValue] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  const IC = "w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all";

  useEffect(() => {
    setPartners(getPartners());
  }, []);

  const filtered = partners.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.phone.includes(search)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const profileError = partnerProfileError(form);
    if (profileError) {
      toast({ title: 'بيانات الشريك غير صحيحة', description: profileError, variant: 'destructive' });
      return;
    }

    const normalizedForm = { ...form, name: form.name.trim(), phone: form.phone.trim(), balance: Number.isFinite(form.balance) ? form.balance : 0 };
    const balanceError = balanceAmountError(normalizedForm.balance);
    if (balanceError) {
      toast({ title: 'رصيد غير صحيح', description: balanceError, variant: 'destructive' });
      return;
    }

    const duplicateError = partnerDuplicateError(partners, normalizedForm, editId);
    if (duplicateError) {
      toast({ title: 'شريك مكرر', description: duplicateError, variant: 'destructive' });
      return;
    }

    if (editId) {
      // تعديل الرصيد مباشرة من نموذج البيانات ممنوع؛ لازم تسوية رصيد بسبب مسجّل في سجل التدقيق.
      const existing = partners.find(p => p.id === editId);
      if (existing && Math.abs((existing.balance || 0) - normalizedForm.balance) >= 0.01) {
        toast({
          title: 'تعديل الرصيد مباشرة ممنوع',
          description: 'استخدم زر «تسوية الرصيد» عشان يتسجل السبب في سجل التدقيق.',
          variant: 'destructive',
        });
        return;
      }
      const updated = partners.map(p => p.id === editId ? { ...p, ...normalizedForm } : p);
      setPartners(updated);
      savePartners(updated);
      toast({ title: '✅ تم تعديل بيانات الشريك', description: normalizedForm.name });
    } else {
      const newPartner: Partner = {
        ...normalizedForm,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      const updated = [...partners, newPartner];
      setPartners(updated);
      savePartners(updated);
      toast({ title: '✅ تم إضافة الشريك', description: normalizedForm.name });
    }
    setShowForm(false);
    setEditId(null);
    setForm({ name: '', phone: '', type: 'supplier', notes: '', balance: 0 });
  };

  function startEdit(partner: Partner) {
    setForm({ name: partner.name, phone: partner.phone, type: partner.type, notes: partner.notes, balance: partner.balance });
    setEditId(partner.id);
    setShowForm(true);
  }

  async function deletePartner(id: string, name: string) {
    const partner = partners.find(p => p.id === id);
    if (partner) {
      const blocked = partnerDeletionError(partner);
      if (blocked) {
        toast({ title: 'مش هينفع الحذف', description: blocked, variant: 'destructive' });
        return;
      }
    }
    const ok = await confirm({
      title: 'حذف شريك',
      message: `هل أنت متأكد من حذف الشريك "${name}"؟`,
      confirmLabel: 'حذف',
      danger: true
    });
    if (!ok) return;

    const updated = partners.filter(p => p.id !== id);
    setPartners(updated);
    savePartners(updated);
    if (partner) {
      try {
        saveAuditEntry(createAuditEntry(user?.id || 'system', 'settings_changed', 'partner', id, { ...partner }, null));
      } catch (error) {
        console.error('partner delete audit failed', error);
      }
    }
    toast({ title: '🗑️ تم الحذف', description: name });
  }

  function startAdjust(partner: Partner) {
    setAdjustTarget(partner);
    setAdjustValue(String(partner.balance));
    setAdjustReason('');
  }

  function submitAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;
    const newBalance = Number(adjustValue);
    const error = partnerBalanceAdjustmentError(adjustTarget.balance, newBalance, adjustReason);
    if (error) {
      toast({ title: 'تسوية غير صحيحة', description: error, variant: 'destructive' });
      return;
    }
    const rounded = Math.round(newBalance * 100) / 100;
    const updated = partners.map(p => p.id === adjustTarget.id ? { ...p, balance: rounded } : p);
    setPartners(updated);
    savePartners(updated);
    try {
      saveAuditEntry(createAuditEntry(
        user?.id || 'system',
        'settings_changed',
        'partner',
        adjustTarget.id,
        { balance: adjustTarget.balance },
        { balance: rounded, reason: adjustReason.trim() },
      ));
    } catch (auditError) {
      console.error('partner balance audit failed', auditError);
    }
    toast({
      title: '✅ تمت تسوية الرصيد',
      description: `${adjustTarget.name}: ${adjustTarget.balance.toLocaleString('ar-EG')} → ${rounded.toLocaleString('ar-EG')} ج.م`,
    });
    setAdjustTarget(null);
  }

  return (
    <div className="space-y-6 animate-fade-in" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
            <Users className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">الشركاء والموزعون</h1>
            <p className="text-sm text-muted-foreground">{partners.length} شريك مسجل</p>
          </div>
        </div>
        <button
          onClick={() => { setEditId(null); setForm({ name: '', phone: '', type: 'supplier', notes: '', balance: 0 }); setShowForm(true); }}
          className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20"
        >
          <Plus className="h-4 w-4" /> إضافة شريك
        </button>
      </div>

      {/* Quick Stats & Search */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4">
        <div className="relative">
          <input
            type="text"
            placeholder="بحث بالاسم أو الهاتف..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className={`${IC} pr-10`}
          />
          <Users className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        </div>
      </div>

      {/* Partners List */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-card rounded-2xl border border-dashed border-border">
          <Users className="w-16 h-16 text-muted-foreground/20 mb-4" />
          <p className="text-muted-foreground font-medium">{partners.length === 0 ? 'لا يوجد شركاء مضافون بعد' : 'لا يوجد شريك يطابق البحث'}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(partner => (
            <div
              key={partner.id}
              className="group flex flex-col p-5 bg-card border border-border rounded-2xl shadow-soft hover:shadow-lg transition-all"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center font-bold text-primary">
                    {partner.name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground">{partner.name}</h3>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Phone className="h-3 w-3" /> {partner.phone || 'بدون هاتف'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                <button
                  onClick={() => startEdit(partner)}
                  aria-label={`تعديل الشريك ${partner.name}`}
                  title="تعديل"
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => deletePartner(partner.id, partner.name)}
                  aria-label={`حذف الشريك ${partner.name}`}
                  className="opacity-0 group-hover:opacity-100 p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                </div>
              </div>
              
              <div className="mt-auto pt-4 border-t border-border/50 flex items-center justify-between">
                <div>
                  <p className="text-[10px] text-muted-foreground font-semibold uppercase">الرصيد الحالي</p>
                  <p className={`text-lg font-black ${partner.balance >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {partner.balance.toLocaleString('ar-EG')} <span className="text-xs font-normal">ج.م</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => startAdjust(partner)}
                    aria-label={`تسوية رصيد الشريك ${partner.name}`}
                    title="تسوية الرصيد (بسبب مسجّل)"
                    className="flex items-center gap-1 text-[10px] font-bold rounded-full border border-border px-2 py-1 text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors"
                  >
                    <Scale className="h-3 w-3" /> تسوية الرصيد
                  </button>
                  <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full font-bold text-muted-foreground">
                    {partner.type === 'supplier' ? 'مورد' : partner.type === 'distributor' ? 'موزع' : 'وكيل'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={() => setShowForm(false)}>
          <div className="w-full max-w-md bg-card rounded-2xl border border-border shadow-2xl p-6 space-y-4 animate-scale-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{editId ? 'تعديل بيانات الشريك' : 'إضافة شريك جديد'}</h2>
              <button onClick={() => setShowForm(false)} className="p-1.5 hover:bg-muted rounded-lg transition-colors"><X className="h-5 w-5 text-muted-foreground"/></button>
            </div>
            
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5">الاسم الكامل *</label>
                <input data-validation="text-only" value={form.name} maxLength={PARTNER_TEXT_LIMITS.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} autoFocus className={IC} placeholder="اسم الشريك المسجل" />
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-muted-foreground mb-1.5">رقم الهاتف</label>
                  <input value={form.phone} maxLength={25} inputMode="tel" onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} className={IC} placeholder="01xxxxxxxxx" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-muted-foreground mb-1.5">نوع الشراكة</label>
                  <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as Partner['type'] }))} className={IC}>
                    <option value="supplier">مورد</option>
                    <option value="distributor">موزع</option>
                    <option value="agent">وكيل</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5">{editId ? 'الرصيد الحالي (ج.م)' : 'الرصيد الافتتاحي (ج.م)'}</label>
                <input
                  type="number"
                  min={-MAX_MONEY_AMOUNT}
                  max={MAX_MONEY_AMOUNT}
                  step="0.01"
                  value={form.balance}
                  readOnly={!!editId}
                  disabled={!!editId}
                  onChange={e => setForm(f => ({ ...f, balance: +e.target.value }))}
                  className={`${IC} ${editId ? 'opacity-70 cursor-not-allowed' : ''}`}
                />
                {editId && (
                  <p className="mt-1 text-[11px] text-muted-foreground">تعديل الرصيد بيتم من «تسوية الرصيد» عشان يتسجل السبب في سجل التدقيق.</p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20">
                  <Save className="h-4 w-4" /> {editId ? 'حفظ التعديلات' : 'حفظ الشريك'}
                </button>
                <button type="button" onClick={() => setShowForm(false)} className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-muted transition-colors">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Balance adjustment modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={() => setAdjustTarget(null)}>
          <div className="w-full max-w-md bg-card rounded-2xl border border-border shadow-2xl p-6 space-y-4 animate-scale-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">تسوية رصيد — {adjustTarget.name}</h2>
              <button onClick={() => setAdjustTarget(null)} className="p-1.5 hover:bg-muted rounded-lg transition-colors"><X className="h-5 w-5 text-muted-foreground"/></button>
            </div>
            <form onSubmit={submitAdjust} noValidate className="space-y-4">
              <div className="rounded-xl bg-muted/50 px-3 py-2 text-sm">
                الرصيد الحالي: <span className="font-black">{adjustTarget.balance.toLocaleString('ar-EG')}</span> ج.م
              </div>
              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5">الرصيد الجديد (ج.م) *</label>
                <input
                  type="number"
                  min={-MAX_MONEY_AMOUNT}
                  max={MAX_MONEY_AMOUNT}
                  step="0.01"
                  value={adjustValue}
                  onChange={e => setAdjustValue(e.target.value)}
                  autoFocus
                  className={IC}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-muted-foreground mb-1.5">سبب التسوية *</label>
                <textarea
                  value={adjustReason}
                  maxLength={PARTNER_TEXT_LIMITS.notes}
                  onChange={e => setAdjustReason(e.target.value)}
                  rows={3}
                  placeholder="مثال: تصحيح رصيد افتتاحي غلط"
                  className={IC}
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="submit" className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20">حفظ التسوية</button>
                <button type="button" onClick={() => setAdjustTarget(null)} className="flex-1 rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-muted transition-colors">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
