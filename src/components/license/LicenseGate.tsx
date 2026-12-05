// ============================================================
// LicenseGate — بوابة الترخيص
//
// - الفترة التجريبية (14 يوم) بتبدأ تلقائيًا أول تشغيل.
// - شريط أعلى التطبيق بيوضح الأيام الباقية، وبيبقى أحمر في آخر 3 أيام.
// - بعد انتهاء الفترة التجريبية التطبيق بيتقفل على شاشة التفعيل (بتقبل
//   التفعيل من غير تسجيل دخول، لأن المالك ممكن يفضل بره).
// - صفحة /login متاحة دايمًا.
// ============================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { KeyRound, ShieldCheck, Clock, Copy, Check } from 'lucide-react';
import { activateWithKey, getCurrentMachineId, getLicenseState } from '@/data/licenseData';
import { canUseLicensedFeatures, TRIAL_DAYS, type LicenseState } from '@/domain/licensing';
import { toast } from '@/hooks/use-toast';
import { CART_MIGRATION_AUTHORIZED_EVENT } from '@/config';

function copyText(text: string) {
  try {
    void navigator.clipboard?.writeText(text);
  } catch {
    // تجاهل: المتصفح ممكن يمنع النسخ بدون HTTPS
  }
}

function ActivationForm({ onActivated }: { onActivated: (state: LicenseState) => void }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestedMachineId, setRequestedMachineId] = useState('');
  let machineId = requestedMachineId;
  try { machineId = getCurrentMachineId(false) || requestedMachineId; } catch { /* Retry, never create an identity over unreadable storage. */ }

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const state = activateWithKey(key);
      toast({ title: 'تم التفعيل', description: 'نسخة كاملة بدون حد زمني' });
      onActivated(state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر التفعيل');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 text-right" dir="rtl">
      <div className="rounded-xl border border-border bg-muted/30 p-3">
        <p className="text-xs text-muted-foreground mb-1">كود الجهاز (ابعت الكود ده للمطوّر عشان تجيب مفتاح التفعيل)</p>
        <div className="flex items-center gap-2">
          <code className="flex-1 text-xs font-mono break-all select-all" dir="ltr">{machineId || 'تعذر تأكيد كود الجهاز'}</code>
          <button
            type="button"
            disabled={!machineId}
            onClick={() => { copyText(machineId); toast({ title: 'تم نسخ كود الجهاز' }); }}
            className="rounded-lg border border-border p-2 hover:bg-muted"
            aria-label="نسخ كود الجهاز"
          >
            <Copy className="h-4 w-4" />
          </button>
        </div>
        {!machineId && <button type="button" className="mt-2 text-xs underline" onClick={() => {
          try { setRequestedMachineId(getCurrentMachineId()); setError(''); }
          catch { setError('تعذر قراءة كود الجهاز. أعد المحاولة بعد استعادة التخزين دون حذف البيانات.'); }
        }}>إظهار كود الجهاز للتفعيل</button>}
      </div>

      <label className="block text-sm font-medium">
        مفتاح التفعيل
        <input
          value={key}
          onChange={(event) => setKey(event.target.value)}
          placeholder="GX-XXXX-XXXX-XXXX-XXXX"
          dir="ltr"
          className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-primary/30"
          autoComplete="off"
        />
      </label>

      {error && <p className="text-sm text-red-500" role="alert">{error}</p>}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
      >
        {busy ? 'جارٍ التفعيل...' : 'تفعيل النسخة'}
      </button>
    </form>
  );
}

export default function LicenseGate({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const [state, setState] = useState<LicenseState | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [readFailed, setReadFailed] = useState(false);

  const refresh = useCallback(() => {
    try {
      const next = getLicenseState();
      setState(next);
      if (canUseLicensedFeatures(next)) {
        window.dispatchEvent(new Event(CART_MIGRATION_AUTHORIZED_EVENT));
      }
      setReadFailed(false);
    } catch {
      // Unknown storage is not permission. Keep the session-owned draft above
      // this boundary, but do not mount protected children (even for one render).
      setState(null);
      setReadFailed(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    // تحديث الحالة كل دقيقة (عدّ الأيام/الانتهاء أثناء الاستخدام)
    const timer = setInterval(refresh, 60_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const isLoginRoute = location.pathname === '/login';
  const unverified = !state || state.status === 'not_started';
  // A high-water timestamp prevents the trial deadline from moving backwards,
  // but it must not leave an unlicensed trial usable while the local clock is
  // materially behind that trusted time. Activated licenses are intentionally
  // not blocked: evaluateLicense reports clockRolledBack=false for them.
  const clockAnomaly = state?.status === 'trial' && state.clockRolledBack;
  const blocked = !canUseLicensedFeatures(state);

  const banner = useMemo(() => {
    if (!state || state.status !== 'trial' || dismissed) return null;
    const urgent = state.daysLeft <= 3;
    return (
      <div
        dir="rtl"
        className={`flex flex-wrap items-center justify-center gap-2 px-4 py-2 text-xs font-medium ${urgent ? 'bg-red-500/15 text-red-600' : 'bg-amber-500/10 text-amber-700'}`}
        role="status"
      >
        <Clock className="h-3.5 w-3.5" />
        <span>
          نسخة تجريبية — باقي {state.daysLeft} يوم من {TRIAL_DAYS}
        </span>
        {urgent && <span className="font-bold">فعّل النسخة قبل ما الفترة تخلص</span>}
        <button type="button" onClick={() => setDismissed(true)} className="underline">إخفاء</button>
      </div>
    );
  }, [state, dismissed]);

  if (blocked && !isLoginRoute) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4" dir="rtl">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-6 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary/10 p-2 text-primary"><KeyRound className="h-6 w-6" /></div>
            <div>
              <h1 className="text-lg font-bold">
                {unverified ? (readFailed ? 'تعذر التحقق من الترخيص' : 'جارٍ التحقق من الترخيص')
                  : clockAnomaly ? 'تحقق من تاريخ ووقت الجهاز' : 'انتهت الفترة التجريبية'}
              </h1>
              <p className="text-xs text-muted-foreground">
                {unverified ? 'لم تُؤكد حالة الترخيص. أعد المحاولة دون حذف بيانات المتجر؛ ستبقى مسودتك في الجلسة.' : clockAnomaly
                  ? 'تم إيقاف الاستخدام التجريبي بسبب اختلاف الوقت عن السجل المحلي الموثوق.'
                  : 'أدخل مفتاح التفعيل لفتح نسختك بالكامل'}
              </p>
            </div>
          </div>
          {clockAnomaly && (
            <div className="space-y-2 rounded-xl border border-amber-300/60 bg-amber-500/10 p-3 text-sm text-amber-900" role="alert">
              <p className="font-semibold">تم رصد فرق كبير عن آخر وقت موثوق.</p>
              <p>اضبط التاريخ والوقت تلقائيًا. يُعاد فحص الترخيص أثناء الاستخدام. لا تحذف بيانات المتجر لمحاولة تصحيح المشكلة.</p>
              <p className="text-xs">تصحيح الساعة لا يضمن استئناف التجربة؛ يلزم زوال اختلاف الوقت وبقاء مدة تجريبية. إذا سبق تسجيل وقت متقدم بالخطأ أو استمر الحظر، تواصل مع الدعم، أو فعّل النسخة بمفتاح صالح مربوط بهذا الجهاز.</p>
            </div>
          )}
          <button type="button" onClick={refresh} className="text-sm underline">إعادة التحقق</button>
          <ActivationForm onActivated={(next) => setState(next)} />
          <p className="text-[11px] text-muted-foreground">
            المفتاح مربوط بجهاز واحد. لو غيرت الجهاز أو أعيد تنصيب ويندوز هتحتاج مفتاح جديد من المطوّر. خذ نسخة احتياطية من الإعدادات قبل أي تغيير كبير في الجهاز.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {banner}
      {state?.status === 'active' && !dismissed && (
        <div className="sr-only" role="status">النسخة مفعّلة</div>
      )}
      {children}
    </>
  );
}

export function LicenseStatusCard({ state }: { state: LicenseState }) {
  const activated = state.status === 'active';
  return (
    <div className="flex items-center gap-3 text-sm">
      {activated ? <ShieldCheck className="h-4 w-4 text-emerald-500" /> : <Clock className="h-4 w-4 text-amber-500" />}
      <span>
        {activated
          ? 'النسخة مفعّلة'
          : state.status === 'expired'
            ? 'انتهت الفترة التجريبية'
            : `تجريبي — باقي ${state.daysLeft} يوم`}
      </span>
    </div>
  );
}

export function LicenseActivationPanel() {
  const [state, setState] = useState<LicenseState>(() => getLicenseState());
  const [copied, setCopied] = useState(false);
  const machineId = getCurrentMachineId();

  return (
    <div className="space-y-4" dir="rtl">
      <LicenseStatusCard state={state} />
      {state.status !== 'active' && (
        <>
          <div className="rounded-xl border border-border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground mb-1">كود الجهاز</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs font-mono break-all select-all" dir="ltr">{machineId}</code>
              <button
                type="button"
                onClick={() => { copyText(machineId); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                className="rounded-lg border border-border p-2 hover:bg-muted"
                aria-label="نسخ كود الجهاز"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <ActivationForm onActivated={setState} />
        </>
      )}
      {state.clockRolledBack && (
        <p className="text-xs text-amber-600">تم رصد تغيير في تاريخ الجهاز — الفترة التجريبية لا تتأثر.</p>
      )}
    </div>
  );
}
