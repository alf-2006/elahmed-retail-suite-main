import { useCallback, useEffect, useMemo, useState } from 'react'
import { createBackup, execute, listBackups, loadCustomerBalance, loadSnapshot, loadStorageStatus, restoreBackup, retryStorage } from './api'
import type { BackupInfo, Receipt, Request, Snapshot, StorageStatus, View } from './contracts'
import { formatCount, formatPiasters, makeOpId, parsePiasters } from './money'

type Notice = { type: 'error' | 'success' | 'info'; text: string } | null

const NAV_ITEMS: Array<{ id: View; label: string; icon: string }> = [
  { id: 'overview', label: 'نظرة عامة', icon: '⌂' },
  { id: 'purchase', label: 'شراء مخزون', icon: '＋' },
  { id: 'sale', label: 'تسجيل بيع', icon: '↗' },
  { id: 'collect', label: 'تحصيل دفعة', icon: '↓' },
  { id: 'customers', label: 'حساب عميل', icon: '◎' },
]

function errorText(error: unknown): string {
  if (typeof error === 'string') return error
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>
    const errors: Record<string, string> = {
      unavailable: 'الجهاز غير موجود في المخزون المتاح أو تم بيعه بالفعل.',
      duplicate_imei: 'رقم IMEI مكرر في الفاتورة أو مسجل من قبل.',
      invalid_imei: 'راجع رقم IMEI: المطلوب ١٥ رقمًا ورقم تحقق صحيح.',
      overcollection: 'المبلغ أكبر من المتبقي على الفاتورة.',
      not_found: 'رقم البيع غير موجود. راجعه في إيصال البيع.',
      conflict: 'معرّف العملية يخص طلبًا سابقًا مختلفًا. راجع الإيصال قبل بدء عملية جديدة.',
      invalid_amount: 'يجب أن يكون المبلغ أكبر من صفر.',
      unsafe_integer: 'المبلغ خارج النطاق المسموح.', overflow: 'العملية تتجاوز الحد الآمن لإجمالي الحساب.',
      invalid_request: 'راجع بيانات العملية. البيع الآجل يحتاج اسم عميل.',
      database: 'تعذّر إتمام الكتابة في قاعدة بيانات الجلسة. أعد المحاولة بنفس معرّف العملية.',
      store_busy: 'هذا المخزن مستخدم حالياً من مثيل آخر للتطبيق. أغلقه ثم أعد المحاولة.',
      store_missing: 'ملف الجلسة غير موجود. أنشئه صراحةً باستخدام --initialize-store ثم أعد التشغيل.',
      restart_required: 'تعذّر تأكيد آخر تغيير. اقفل البرنامج وافتحه من غير --initialize-store ثم راجع الرصيد قبل أي عملية جديدة.',
      packaged_only: 'مخزن الإنتاج متاح في النسخة المجمّعة فقط، وليس من خادم التطوير.',
      store_exists: 'ملف الجلسة موجود بالفعل، لذلك رُفض الإنشاء الصامت.',
      active_unavailable: 'تعذّر فتح الجيل النشط، ويمكن الاستعادة فقط من نسخة احتياطية تختارها صراحةً.',
      storage_not_ready: 'التخزين غير جاهز؛ لا يمكن تنفيذ عمليات مالية الآن.',
      storage_path_unsafe: 'مسار التخزين غير آمن للاستخدام الدائم.',
      invalid_db_mode: 'وضع قاعدة البيانات غير صحيح. استخدم test أو development أو production.',
    }
    if (typeof record.code === 'string' && Object.hasOwn(errors, record.code)) return errors[record.code]
    for (const key of ['message', 'error', 'reason', 'kind']) {
      if (typeof record[key] === 'string' && record[key]) return record[key] as string
    }
    try { return JSON.stringify(error) } catch { return 'تعذر تنفيذ العملية.' }
  }
  return 'تعذر تنفيذ العملية.'
}

function splitImeis(value: string): string[] {
  return value.split(/[\n,،]+/).map((item) => item.trim()).filter(Boolean)
}

function MetricCard({ label, value, detail, primary = false, count = false }: { label: string; value: string; detail?: string; primary?: boolean; count?: boolean }) {
  return <article className={`metric-card${primary ? ' primary' : ''}`}>
    <div className="metric-label">{label}</div>
    <div className={`metric-value${count ? ' count' : ''}`}>{value}</div>
    {detail && <div className="metric-detail">{detail}</div>}
  </article>
}

function NoticeBanner({ notice }: { notice: Notice }) {
  if (!notice) return null
  return <div className={`status ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'} aria-live="polite">
    <span className="status-mark" aria-hidden="true">{notice.type === 'error' ? '!' : notice.type === 'success' ? '✓' : 'i'}</span>
    <span>{notice.text}</span>
  </div>
}

function modeLabel(mode: string): string {
  return ({ test: 'اختبار مؤقت', development: 'تطوير', production: 'إنتاج' } as Record<string, string>)[mode] ?? mode
}

function backupReason(reason: unknown): string {
  return ({ manual: 'يدوية', 'pre-migration': 'قبل ترقية المخطط', 'pre-restore': 'قبل الاستعادة' } as Record<string, string>)[String(reason)] ?? String(reason || 'غير محدد')
}

function backupDate(value: unknown): string {
  const date = new Date(Number(value))
  return Number.isNaN(date.getTime()) ? 'وقت غير معروف' : date.toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })
}

function backupSize(value: unknown): string {
  const bytes = Number(value)
  return Number.isFinite(bytes) ? `${new Intl.NumberFormat('ar-EG').format(bytes)} بايت` : 'حجم غير معروف'
}

function StoragePanel({ status, onStatus, onFinancialRefresh }: { status: StorageStatus; onStatus: (status: StorageStatus) => void; onFinancialRefresh: () => Promise<boolean> }) {
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>(null)
  const recoveryOnly = !status.ready && status.code === 'active_unavailable'

  const refreshBackups = async () => {
    setBusy(true); setMessage(null)
    try { setBackups(await listBackups()) }
    catch (error) { setMessage({ type: 'error', text: errorText(error) }) }
    finally { setBusy(false) }
  }

  const backup = async () => {
    setBusy(true); setMessage(null)
    try {
      const created = await createBackup()
      setBackups((current) => [created, ...current.filter((item) => item.id !== created.id)])
      setMessage({ type: 'success', text: `تم إنشاء النسخة الاحتياطية ${created.id}.` })
    } catch (error) { setMessage({ type: 'error', text: errorText(error) }) }
    finally { setBusy(false) }
  }

  const restore = async () => {
    if (!selectedId) return setMessage({ type: 'error', text: 'اختر نسخة احتياطية قبل الاستعادة.' })
    setBusy(true); setMessage(null)
    try {
      const next = await restoreBackup(selectedId)
      onStatus(next)
      const refreshed = await onFinancialRefresh()
      setConfirming(false)
      setMessage(refreshed ? { type: 'success', text: `تمت الاستعادة من النسخة ${selectedId} وتحديث الملخص المالي.` } : { type: 'error', text: 'تمت الاستعادة، لكن تعذّر تحديث الملخص المالي.' })
    } catch (error) {
      setMessage({ type: 'error', text: errorText(error) });
      try { onStatus(await loadStorageStatus()) } catch { /* Keep the original verified failure visible. */ }
    }
    finally { setBusy(false) }
  }

  return <section className="panel storage-panel" data-testid="storage-status" aria-labelledby="storage-title">
    <div className="panel-header"><div><p className="section-kicker">دورة حياة التخزين</p><h2 id="storage-title" className="panel-title">نسخ الجلسة واستعادتها</h2><p className="panel-caption">الوضع: {modeLabel(status.mode)} · الحالة: {status.ready ? 'جاهز' : 'محجوب'}</p></div><span className={`storage-badge${status.ready ? ' ready' : ' blocked'}`}>{status.ready ? 'جاهز' : 'محجوب'}</span></div>
    <div className="storage-status-copy" aria-live="polite">{status.code && <code data-testid="storage-code">{status.code}</code>}{status.message && <span>{errorText({ code: status.code, message: status.message })}</span>}{status.ready && <span data-testid="storage-mode">{modeLabel(status.mode)}</span>}</div>
    {message && <NoticeBanner notice={message} />}
    {status.ready && <div className="storage-actions"><button type="button" className="primary-button" data-testid="backup-create" onClick={backup} disabled={busy || status.busy}>إنشاء نسخة احتياطية</button><button type="button" className="ghost-button" data-testid="backup-refresh" onClick={refreshBackups} disabled={busy || status.busy}>عرض النسخ</button></div>}
    {recoveryOnly && <div className="storage-actions"><button type="button" className="ghost-button" data-testid="backup-refresh" onClick={refreshBackups} disabled={busy}>عرض نسخ الاستعادة</button></div>}
    {backups.length > 0 && <div className="backup-list" data-testid="backup-list" role="radiogroup" aria-label="النسخ الاحتياطية">{backups.map((backupInfo) => <label key={backupInfo.id} className="backup-option" data-testid={`backup-id-${backupInfo.id}`}><input type="radio" name="backup" value={backupInfo.id} checked={selectedId === backupInfo.id} onChange={() => { setSelectedId(backupInfo.id); setConfirming(false) }} /><span><strong>{backupInfo.id}</strong><small>{backupReason(backupInfo.reason)} · {backupDate(backupInfo.created_at)} · {backupSize(backupInfo.length)}</small></span></label>)}<div className="storage-actions"><button type="button" className="primary-button" data-testid="backup-restore" onClick={() => setConfirming(true)} disabled={!selectedId || busy}>استعادة النسخة المحددة</button></div></div>}
    {confirming && <div className="confirm-box" role="alertdialog" aria-labelledby="restore-confirm-title" aria-describedby="restore-confirm-copy"><strong id="restore-confirm-title">تأكيد الاستعادة</strong><p id="restore-confirm-copy">سيتم استبدال حالة الجلسة الحالية بالنسخة {selectedId}. لا يتم اختيار نسخة تلقائياً.</p><div className="storage-actions"><button type="button" className="primary-button" data-testid="backup-restore-confirm" onClick={restore} disabled={busy}>تأكيد الاستعادة</button><button type="button" className="ghost-button" data-testid="backup-restore-cancel" onClick={() => setConfirming(false)} disabled={busy}>إلغاء</button></div></div>}
  </section>
}

function BlockedStorage({ status, onStatus, onRetry, onFinancialRefresh }: { status: StorageStatus; onStatus: (status: StorageStatus) => void; onRetry: () => Promise<void>; onFinancialRefresh: () => Promise<boolean> }) {
  return <main className="blocked-shell" data-testid="storage-blocked"><section className="panel blocked-panel" data-testid="storage-status"><p className="eyebrow">التطبيق متوقف للحماية · {modeLabel(status.mode)}</p><h1>تعذّر فتح مخزن الجلسة</h1><p className="topbar-subtitle">لن تظهر أي عمليات مالية حتى يصبح مخزن البيانات جاهزاً. لا يتم قبول مسار قاعدة بيانات من الواجهة.</p><div className="blocked-code"><span>رمز الحالة</span><code data-testid="storage-code">{status.code ?? 'storage_not_ready'}</code></div><p role="alert">{status.message ? errorText({ code: status.code, message: status.message }) : 'التخزين غير جاهز.'}</p><div className="storage-actions"><button type="button" className="primary-button" data-testid="storage-retry" disabled={status.code === 'restart_required'} onClick={() => { void onRetry() }}>إعادة المحاولة</button></div></section>{status.code === 'active_unavailable' && <StoragePanel status={status} onStatus={onStatus} onFinancialRefresh={onFinancialRefresh} />}</main>
}

function OperationFooter({ opId, onNew, testId }: { opId: string; onNew: () => void; testId: string }) {
  return <div className="form-footer">
    <div className="op-id"><strong>معرّف العملية الثابت</strong><br />{opId}</div>
    <button type="button" className="ghost-button" data-testid={testId} onClick={onNew}>عملية جديدة</button>
  </div>
}

function PageHeader({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) {
  return <div className="topbar">
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="topbar-subtitle">{subtitle}</p>
    </div>
  </div>
}

function Dashboard({ snapshot, onNavigate, refresh, loading }: { snapshot: Snapshot | null; onNavigate: (view: View) => void; refresh: () => void; loading: boolean }) {
  const value = snapshot ? formatPiasters(snapshot.cash) : '—'
  return <>
    <PageHeader eyebrow="لوحة المتجر" title="حركة جلسة التجربة" subtitle="تتبّع النقد، المخزون، والذمم من مكان واحد." />
    <div className="metric-grid" data-testid="financial-snapshot" aria-label="ملخص الحسابات">
      <MetricCard label="النقدية" value={value} detail="بالجنيه المصري" primary />
      <MetricCard label="الذمم المدينة" value={snapshot ? formatPiasters(snapshot.receivable) : '—'} detail="مبالغ مستحقة من العملاء" />
      <MetricCard label="المتاح للبيع" value={snapshot ? formatCount(snapshot.available) : '—'} detail="أجهزة تحمل IMEI" count />
      <MetricCard label="الذمم الدائنة" value={snapshot ? formatPiasters(snapshot.payable) : '—'} detail="مبالغ مستحقة للموردين" />
    </div>
    <div className="page-grid">
      <section className="panel">
        <div className="panel-header">
          <div><h2 className="panel-title">ابدأ من هنا</h2><p className="panel-caption">تعمل هذه الجلسة وفق وضع التخزين الظاهر في حالة المخزن، من دون قبول مسارات خارجية.</p></div>
          <button type="button" className="ghost-button" data-testid="refresh-button" onClick={refresh} disabled={loading}>تحديث</button>
        </div>
        <div className="quick-actions">
          <button type="button" className="quick-action" data-testid="quick-purchase" onClick={() => onNavigate('purchase')}><span><strong>إضافة شراء</strong><span>أدخل المورد وأجهزة IMEI</span></span><b className="arrow" aria-hidden="true">←</b></button>
          <button type="button" className="quick-action" data-testid="quick-sale" onClick={() => onNavigate('sale')}><span><strong>تسجيل بيع</strong><span>بيع نقدي أو على الحساب</span></span><b className="arrow" aria-hidden="true">←</b></button>
          <button type="button" className="quick-action" data-testid="quick-collect" onClick={() => onNavigate('collect')}><span><strong>تحصيل دفعة</strong><span>سجّل دفعة جزئية أو نهائية</span></span><b className="arrow" aria-hidden="true">←</b></button>
        </div>
      </section>
      <section className="panel compact">
        <p className="section-kicker">ملخص العمليات</p>
        <div className="summary-list">
          <SummaryRow label="المشتريات" value={snapshot ? formatCount(snapshot.purchases) : '—'} />
          <SummaryRow label="المبيعات" value={snapshot ? formatCount(snapshot.sales) : '—'} />
          <SummaryRow label="الدفعات المحصلة" value={snapshot ? formatCount(snapshot.payments) : '—'} />
          <SummaryRow label="تكلفة البضاعة المباعة" value={snapshot ? formatPiasters(snapshot.cogs) : '—'} />
        </div>
      </section>
    </div>
  </>
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '13px 0', borderBottom: '1px solid #edf0ed', fontSize: 12 }}><span style={{ color: '#71807a' }}>{label}</span><strong>{value}</strong></div>
}

function PurchasePage({ run, busy, notice, receipt, clearNotice }: { run: (request: Request) => Promise<void>; busy: boolean; notice: Notice; receipt: Receipt | null; clearNotice: (message?: string) => void }) {
  const [supplier, setSupplier] = useState('')
  const [sku, setSku] = useState('')
  const [imeis, setImeis] = useState('')
  const [unitCost, setUnitCost] = useState('')
  const [opId, setOpId] = useState(() => makeOpId('purchase'))
  const count = splitImeis(imeis).length
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); clearNotice()
    const parsedCost = parsePiasters(unitCost)
    const parsedImeis = splitImeis(imeis)
    if (!supplier.trim()) return clearNotice('أدخل اسم المورد.')
    if (!sku.trim()) return clearNotice('أدخل الصنف أو رمز SKU.')
    if (!parsedImeis.length) return clearNotice('أدخل رقم IMEI واحداً على الأقل.')
    if (parsedCost === null) return clearNotice('أدخل تكلفة صحيحة بالجنيه المصري: أرقام فقط، أو فواصل آلاف من ثلاث خانات، ثم كسراً من خانة أو خانتين.')
    await run({ kind: 'purchase', op_id: opId, supplier: supplier.trim(), sku: sku.trim(), imeis: parsedImeis, unit_cost: parsedCost })
  }
  return <>
    <PageHeader eyebrow="المخزون" title="إضافة شراء" subtitle="سجّل تكلفة الوحدة وأرقام IMEI كما وردت من المورد." />
    <NoticeBanner notice={notice} />
    <section className="panel form-shell">
      <div className="panel-header"><div><h2 className="panel-title">بيانات الشراء</h2><p className="panel-caption">استلام على حساب المورد، من غير خصم من الدرج. افصل أرقام IMEI بسطر أو فاصلة.</p></div></div>
      <form onSubmit={submit} onChange={() => undefined}>
        <div className="form-grid">
          <div className="field"><label htmlFor="purchase-supplier">المورد</label><input id="purchase-supplier" data-testid="purchase-supplier" className="input" value={supplier} onChange={(event) => setSupplier(event.target.value)} placeholder="اسم المورد" required /></div>
          <div className="field"><label htmlFor="purchase-sku">الصنف / SKU</label><input id="purchase-sku" data-testid="purchase-sku" className="input ltr" value={sku} onChange={(event) => setSku(event.target.value)} placeholder="SKU-001" required /></div>
          <div className="field full"><label htmlFor="purchase-imeis">أرقام IMEI <span className="field-hint">({count.toLocaleString('ar-EG')} جهاز)</span></label><textarea id="purchase-imeis" data-testid="purchase-imeis" className="textarea ltr" value={imeis} onChange={(event) => setImeis(event.target.value)} placeholder={'356789012345678\n356789012345679'} required /></div>
          <div className="field"><label htmlFor="purchase-unit-cost">تكلفة الوحدة <span className="field-hint">بالجنيه المصري</span></label><input id="purchase-unit-cost" data-testid="purchase-unit-cost" className="input ltr" inputMode="decimal" value={unitCost} onChange={(event) => setUnitCost(event.target.value)} placeholder="12,500.00" required /></div>
        </div>
        <OperationFooter opId={opId} onNew={() => { setOpId(makeOpId('purchase')); clearNotice() }} testId="purchase-new-op" />
        <button type="submit" data-testid="purchase-submit" className="primary-button" disabled={busy} style={{ marginTop: 16 }}>{busy ? 'جارٍ الحفظ…' : 'حفظ الشراء'}</button>
      </form>
      {receipt && receipt.kind === 'purchase' && <ReceiptCard receipt={receipt} />}
    </section>
  </>
}

function SalePage({ run, busy, notice, receipt, clearNotice }: { run: (request: Request) => Promise<void>; busy: boolean; notice: Notice; receipt: Receipt | null; clearNotice: (message?: string) => void }) {
  const [imei, setImei] = useState('')
  const [customer, setCustomer] = useState('')
  const [price, setPrice] = useState('')
  const [paidNow, setPaidNow] = useState('')
  const [opId, setOpId] = useState(() => makeOpId('sale'))
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); clearNotice()
    const parsedPrice = parsePiasters(price)
    const parsedPaid = parsePiasters(paidNow)
    if (!imei.trim()) return clearNotice('أدخل رقم IMEI.')
    if (parsedPrice === null) return clearNotice('أدخل سعر بيع صحيح بالجنيه المصري: أرقام فقط، أو فواصل آلاف من ثلاث خانات، ثم كسراً من خانة أو خانتين.')
    if (parsedPaid === null) return clearNotice('أدخل قيمة المدفوع الآن بصيغة جنيه مصري صحيحة.')
    if (parsedPaid > parsedPrice) return clearNotice('لا يمكن أن يتجاوز المدفوع الآن سعر البيع.')
    await run({ kind: 'sale', op_id: opId, imei: imei.trim(), customer: customer.trim() || null, price: parsedPrice, paid_now: parsedPaid })
  }
  return <>
    <PageHeader eyebrow="المبيعات" title="تسجيل بيع" subtitle="اختر بيعاً نقدياً أو اترك رصيداً مستحقاً على حساب العميل." />
    <NoticeBanner notice={notice} />
    <section className="panel form-shell">
      <div className="panel-header"><div><h2 className="panel-title">بيانات البيع</h2><p className="panel-caption">رقم البيع هو نفسه معرّف العملية الظاهر أدناه.</p></div></div>
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="field full"><label htmlFor="sale-imei">رقم IMEI</label><input id="sale-imei" data-testid="sale-imei" className="input ltr" value={imei} onChange={(event) => setImei(event.target.value)} placeholder="356789012345678" required /></div>
          <div className="field full"><label htmlFor="sale-customer">العميل <span className="field-hint">اختياري للبيع النقدي</span></label><input id="sale-customer" data-testid="sale-customer" className="input" value={customer} onChange={(event) => setCustomer(event.target.value)} placeholder="اسم العميل أو اتركه فارغاً" /></div>
          <div className="field"><label htmlFor="sale-price">سعر البيع <span className="field-hint">بالجنيه المصري</span></label><input id="sale-price" data-testid="sale-price" className="input ltr" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="15,000.00" required /></div>
          <div className="field"><label htmlFor="sale-paid-now">المدفوع الآن <span className="field-hint">بالجنيه المصري</span></label><input id="sale-paid-now" data-testid="sale-paid-now" className="input ltr" inputMode="decimal" value={paidNow} onChange={(event) => setPaidNow(event.target.value)} placeholder="15,000.00" required /></div>
        </div>
        <OperationFooter opId={opId} onNew={() => { setOpId(makeOpId('sale')); clearNotice() }} testId="sale-new-op" />
        <button type="submit" data-testid="sale-submit" className="primary-button" disabled={busy} style={{ marginTop: 16 }}>{busy ? 'جارٍ الحفظ…' : 'حفظ البيع'}</button>
      </form>
      {receipt && receipt.kind === 'sale' && <ReceiptCard receipt={receipt} saleId />}
    </section>
  </>
}

function CollectionPage({ run, busy, notice, receipt, clearNotice }: { run: (request: Request) => Promise<void>; busy: boolean; notice: Notice; receipt: Receipt | null; clearNotice: (message?: string) => void }) {
  const [saleId, setSaleId] = useState('')
  const [amount, setAmount] = useState('')
  const [opId, setOpId] = useState(() => makeOpId('collect'))
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); clearNotice()
    const parsedAmount = parsePiasters(amount)
    if (!saleId.trim()) return clearNotice('أدخل رقم البيع الموجود في الإيصال.')
    if (parsedAmount === null) return clearNotice('أدخل قيمة دفعة صحيحة بالجنيه المصري: أرقام فقط، أو فواصل آلاف من ثلاث خانات، ثم كسراً من خانة أو خانتين.')
    await run({ kind: 'collect', op_id: opId, sale_id: saleId.trim(), amount: parsedAmount })
  }
  return <>
    <PageHeader eyebrow="التحصيل" title="تحصيل دفعة" subtitle="سجّل دفعة جزئية ثم أنشئ عملية جديدة لإغلاق المتبقي." />
    <NoticeBanner notice={notice} />
    <section className="panel form-shell">
      <div className="panel-header"><div><h2 className="panel-title">بيانات التحصيل</h2><p className="panel-caption">استخدم رقم البيع الظاهر في إيصال البيع.</p></div></div>
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="field full"><label htmlFor="collection-sale-id">رقم البيع / Sale ID</label><input id="collection-sale-id" data-testid="collection-sale-id" className="input ltr" value={saleId} onChange={(event) => setSaleId(event.target.value)} placeholder="sale-…" required /></div>
          <div className="field"><label htmlFor="collection-amount">قيمة الدفعة <span className="field-hint">بالجنيه المصري</span></label><input id="collection-amount" data-testid="collection-amount" className="input ltr" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="1,000.00" required /></div>
        </div>
        <OperationFooter opId={opId} onNew={() => { setOpId(makeOpId('collect')); clearNotice() }} testId="collection-new-op" />
        <button type="submit" data-testid="collection-submit" className="primary-button" disabled={busy} style={{ marginTop: 16 }}>{busy ? 'جارٍ الحفظ…' : 'حفظ التحصيل'}</button>
      </form>
      {receipt && receipt.kind === 'collect' && <ReceiptCard receipt={receipt} />}
    </section>
  </>
}

function CustomersPage({ notice, balance, search, busy, showError }: { notice: Notice; balance: { customer: string; amount: number } | null; search: (customer: string) => Promise<void>; busy: boolean; showError: (message: string) => void }) {
  const [customer, setCustomer] = useState('')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const value = customer.trim()
    if (!value) return showError('أدخل اسم العميل للبحث عن رصيده.')
    await search(value)
  }
  return <>
    <PageHeader eyebrow="العملاء" title="حساب عميل" subtitle="اعرض الرصيد المستحق لعميل واحد من قاعدة البيانات." />
    <NoticeBanner notice={notice} />
    <section className="panel form-shell">
      <div className="panel-header"><div><h2 className="panel-title">البحث عن رصيد</h2><p className="panel-caption">اكتب اسم العميل كما ظهر في إيصال البيع.</p></div></div>
      <form className="customer-search" onSubmit={submit}>
        <label htmlFor="customer-search" className="visually-hidden">اسم العميل</label>
        <input id="customer-search" data-testid="customer-search" className="input" value={customer} onChange={(event) => setCustomer(event.target.value)} placeholder="اكتب اسم العميل" required />
        <button type="submit" data-testid="customer-search-submit" className="primary-button" disabled={busy}>{busy ? '…' : 'عرض الرصيد'}</button>
      </form>
      {balance ? <div className="balance-result"><div><p>الرصيد المستحق على</p><strong>{balance.customer}</strong></div><div className="balance-amount">{formatPiasters(balance.amount)}</div></div> : <div className="empty-state">لم يتم إجراء بحث بعد.</div>}
    </section>
  </>
}

function ReceiptCard({ receipt, saleId = false }: { receipt: Receipt; saleId?: boolean }) {
  return <div className="receipt" role="status" data-testid="receipt">
    <p className="receipt-title">تم قبول العملية</p>
    <p className="receipt-copy">{saleId ? 'تم إنشاء البيع. استخدم معرّف العملية كرقم البيع عند التحصيل.' : 'تم حفظ الإيصال في جلسة التطبيق الحالية.'}</p>
    <code className="receipt-id" data-testid="receipt-op-id">{receipt.op_id}</code>
  </div>
}

export default function App() {
  const [view, setView] = useState<View>('overview')
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [busy, setBusy] = useState(false)
  const [connected, setConnected] = useState(false)
  const [customerBalance, setCustomerBalance] = useState<{ customer: string; amount: number } | null>(null)

  const refresh = useCallback(async (announce = true): Promise<boolean> => {
    try {
      const next = await loadSnapshot()
      setSnapshot(next)
      setConnected(true)
      return true
    } catch (error) {
      setConnected(false)
      if (announce) setNotice({ type: 'error', text: `تعذّر تحديث بيانات الجلسة: ${errorText(error)}` })
      return false
    }
  }, [])

  useEffect(() => {
    let active = true
    void loadStorageStatus().then((status) => {
      if (!active) return
      setStorageStatus(status)
      if (status.ready) void refresh()
    }).catch((error: unknown) => {
      if (!active) return
      const record = error && typeof error === 'object' ? error as Record<string, unknown> : {}
      setStorageStatus({ mode: 'unknown', ready: false, code: typeof record.code === 'string' ? record.code : 'bridge_unavailable', message: errorText(error) })
    })
    return () => { active = false }
  }, [refresh])

  const retryStorageConnection = useCallback(async () => {
    try {
      const next = await retryStorage()
      setStorageStatus(next)
      if (next.ready) await refresh()
    } catch (error: unknown) {
      const record = error && typeof error === 'object' ? error as Record<string, unknown> : {}
      setStorageStatus((current) => ({ mode: current?.mode ?? 'unknown', ready: false, code: typeof record.code === 'string' ? record.code : current?.code ?? 'storage_not_ready', message: errorText(error) }))
    }
  }, [refresh])

  const run = useCallback(async (request: Request) => {
    setBusy(true); setNotice(null); setReceipt(null)
    try {
      const nextReceipt = await execute(request)
      setReceipt(nextReceipt)
      setCustomerBalance(null)
      const refreshed = await refresh(false)
      setNotice(refreshed
        ? { type: 'success', text: 'تم حفظ العملية بنجاح. معرّف العملية محفوظ لإعادة المحاولة الآمنة.' }
        : { type: 'info', text: 'تم حفظ العملية، لكن تعذّر تحديث الملخص. اضغط «تحديث» للمحاولة مرة أخرى.' })
    } catch (error) {
      setNotice({ type: 'error', text: `فشل حفظ العملية ولم يتم تأكيدها: ${errorText(error)}` })
    } finally { setBusy(false) }
  }, [refresh])

  const searchCustomer = useCallback(async (customer: string) => {
    if (!customer) return
    setBusy(true); setNotice(null); setCustomerBalance(null)
    try {
      const amount = await loadCustomerBalance(customer)
      setCustomerBalance({ customer, amount })
      setConnected(true)
    } catch (error) {
      setNotice({ type: 'error', text: errorText(error) })
    } finally { setBusy(false) }
  }, [])

  const currentLabel = useMemo(() => NAV_ITEMS.find((item) => item.id === view)?.label ?? 'نظرة عامة', [view])
  const clearNotice = (message?: string) => {
    setReceipt(null)
    setNotice(message ? { type: 'error', text: message } : null)
  }
  const showError = (message: string) => { setReceipt(null); setNotice({ type: 'error', text: message }) }
  const refreshAfterRestore = useCallback(async () => {
    setReceipt(null)
    setCustomerBalance(null)
    setNotice(null)
    return refresh(false)
  }, [refresh])
  const page = view === 'overview'
    ? <><Dashboard snapshot={snapshot} onNavigate={setView} refresh={refresh} loading={busy} /><StoragePanel status={storageStatus!} onStatus={setStorageStatus} onFinancialRefresh={refreshAfterRestore} /></>
    : view === 'purchase'
      ? <PurchasePage run={run} busy={busy} notice={notice} receipt={receipt} clearNotice={clearNotice} />
      : view === 'sale'
        ? <SalePage run={run} busy={busy} notice={notice} receipt={receipt} clearNotice={clearNotice} />
        : view === 'collect'
          ? <CollectionPage run={run} busy={busy} notice={notice} receipt={receipt} clearNotice={clearNotice} />
          : <CustomersPage notice={notice} balance={customerBalance} search={searchCustomer} busy={busy} showError={showError} />

  if (!storageStatus) return <main className="blocked-shell" data-testid="storage-status"><section className="panel blocked-panel"><p className="eyebrow">الأحمد 2.0</p><h1>جارٍ فتح مخزن الجلسة</h1><p className="topbar-subtitle">يتم التحقق من دورة حياة التخزين قبل إتاحة العمليات المالية.</p></section></main>
  if (!storageStatus.ready) return <BlockedStorage status={storageStatus} onStatus={setStorageStatus} onRetry={retryStorageConnection} onFinancialRefresh={refreshAfterRestore} />

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark" aria-hidden="true">أ</div><div className="brand-copy"><strong>الأحمد 2.0</strong><span>إدارة الأجهزة بسهولة</span></div></div>
      <p className="nav-label">التنقل</p>
      <nav className="nav-list" aria-label="التنقل الرئيسي">
        {NAV_ITEMS.map((item) => <button key={item.id} type="button" className={`nav-item${view === item.id ? ' active' : ''}`} data-testid={`nav-${item.id}`} aria-current={view === item.id ? 'page' : undefined} onClick={() => { setView(item.id); setNotice(null); setReceipt(null) }}><span className="nav-icon" aria-hidden="true">{item.icon}</span>{item.label}</button>)}
      </nav>
      <div className="sidebar-note">يُدار التخزين حسب الوضع المحدد عند التشغيل.<br />كل عملية تحمل معرّفاً ثابتاً لمنع التكرار.</div>
    </aside>
    <main className="main" id="main-content">
      <div className="content">
        <div className="connection-pill" aria-live="polite"><span className={`connection-dot${connected ? ' connected' : ''}`} aria-hidden="true" />{connected ? 'متصل بقاعدة بيانات الجلسة' : 'في انتظار الاتصال'}<span style={{ color: '#a0aaa5' }}>·</span>{currentLabel}</div>
        {page}
      </div>
    </main>
  </div>
}
