// ── Backup Tab ────────────────────────────────────────────────
import { useState, useEffect } from 'react';
import { Database, FileDown, FileUp, FolderOpen, HardDriveDownload, CalendarClock, RotateCcw, Archive, ShieldCheck, Loader2 } from 'lucide-react';
import SectionCard from '@/components/settings/SectionCard';
import ToggleRow from '@/components/settings/ToggleRow';
import { useToast } from '@/hooks/use-toast';
import { useConfirm } from '@/components/confirm/confirmContext';
import {
    getBackupSettings, saveBackupSettings, downloadManualBackup,
    restoreBackupData, saveDirHandle, getDirHandle
} from '@/data/backupData';
import { verifyBackupChecksum, type BackupData } from '@/lib/backupRestore';
import { useOptionalAuth } from '@/contexts/AuthContext';
import { canRestoreBackup, RESTORE_USERS_DENIED_MESSAGE } from '@/domain/backupPermissions';
import {
    getMonthlyResetSettings, saveMonthlyResetSettings,
    archiveCurrentPeriod, getMonthlyArchive,
    buildPeriodSnapshot,
    MonthlyArchiveEntry,
} from '@/data/monthlyResetData';
import {
    isElectronBackupsAvailable, listElectronBackups, createElectronBackup,
    restoreElectronBackup, formatBackupSize, type ElectronBackupEntry,
} from '@/lib/electronBackups';

const isBackupDataKey = (key: string) => key.startsWith('gx_') || key.startsWith('elahmed') || key === 'categories' || key === 'app_settings';

const IC = "w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring placeholder:text-muted-foreground/60";

export default function BackupTab() {
    const { toast } = useToast();
    const { confirm } = useConfirm();
    const auth = useOptionalAuth();
    // النسخة بتشمل حسابات المستخدمين: من معندوش صلاحية «المستخدمين» ماينفعش
    // يستعيد نسخة ويكوّن لنفسه حساب مالك جديد (تصعيد صلاحيات).
    const canRestoreUsers = !auth || auth.hasPermission('users');

    // ─ Backup ─
    const [backupSettings, setBackupSettings] = useState(() => getBackupSettings());
    const [hasBackupDir, setHasBackupDir] = useState(false);

    useEffect(() => {
        getDirHandle().then(handle => setHasBackupDir(!!handle));
    }, []);

    const handleSaveBackupSettings = () => {
        saveBackupSettings(backupSettings);
        toast({ title: '✅ تم حفظ إعدادات النسخ الاحتياطي' });
    };

    const handleChooseBackupDir = async () => {
        try {
            const win = window as Window & { showDirectoryPicker?: (opts?: { mode?: 'readwrite' }) => Promise<FileSystemDirectoryHandle> };
            if (!win.showDirectoryPicker) {
                toast({ title: 'خطأ', description: 'متصفحك لا يدعم خاصية التحديد التلقائي للمجلدات.', variant: 'destructive' });
                return;
            }
            const dirHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
            await saveDirHandle(dirHandle);
            setHasBackupDir(true);
            toast({ title: '✅ تم تحديد مجلد الحفظ التلقائي بنجاح' });
        } catch (err) {
            console.error(err);
        }
    };

    const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
            const text = ev.target?.result as string;
            // نسخة ناقصة (فيها جزء من البيانات فقط) كانت تمسح كل ما ليس فيها بصمت —
            // نطلب تأكيدًا صريحًا قبل المتابعة.
            let parsed: unknown = null;
            try { parsed = JSON.parse(text); } catch { parsed = null; }
            const isRecord = parsed && typeof parsed === 'object' && !Array.isArray(parsed);
            if (!canRestoreBackup(parsed, canRestoreUsers)) {
                toast({
                    title: 'الاستعادة غير مسموحة',
                    description: RESTORE_USERS_DENIED_MESSAGE,
                    variant: 'destructive',
                });
                e.target.value = '';
                return;
            }
            const manifest = isRecord && 'manifest' in (parsed as Record<string, unknown>)
                ? (parsed as Record<string, unknown>).manifest as Record<string, unknown> | null
                : null;

            // Manifest backups carry a SHA-256 checksum: refuse a file that was
            // truncated or edited instead of loading half-corrupted data.
            if (manifest) {
                const check = await verifyBackupChecksum(parsed as BackupData);
                if (!check.ok) {
                    toast({ title: 'ملف النسخة غير سليم', description: check.reason || 'فشل التحقق من بصمة الملف — لم يتم تغيير أي بيانات', variant: 'destructive' });
                    e.target.value = '';
                    return;
                }
            }

            // نسخة جزئية (quickBackup) لا تحتوي كل الأقسام — استعادتها تمسح
            // كل ما ليس فيها إن لم نحافظ على الباقي، لذلك نطلب تأكيداً صريحاً.
            if (manifest && manifest.partial === true) {
                const proceed = await confirm({
                    title: 'نسخة احتياطية جزئية',
                    message: 'هذه النسخة تحتوي على بيانات أساسية فقط (مبيعات، مستخدمون، مخزون مختار). سيتم استبدال هذه الأقسام فقط وترك باقي البيانات كما هي. هل تريد المتابعة؟',
                    confirmLabel: 'استعادة النسخة الجزئية',
                    danger: true,
                });
                if (!proceed) {
                    toast({ title: 'تم إلغاء الاستعادة', description: 'لم يتم تغيير أي بيانات' });
                    e.target.value = '';
                    return;
                }
            }

            if (isRecord && !manifest) {
                const fileKeys = Object.keys(parsed as Record<string, unknown>).filter(isBackupDataKey).length;
                let currentKeys = 0;
                for (let i = 0; i < localStorage.length; i++) {
                    const key = localStorage.key(i);
                    if (key && isBackupDataKey(key)) currentKeys += 1;
                }
                if (fileKeys < currentKeys) {
                    const proceed = await confirm({
                        title: 'ملف النسخة ناقص',
                        message: `الملف يحتوي على ${fileKeys} مجموعة بيانات فقط بينما النظام الحالي به ${currentKeys}. الاستعادة ستمسح أي بيانات غير موجودة في الملف. هل تريد المتابعة؟`,
                        confirmLabel: 'استعادة على أي حال',
                        danger: true,
                    });
                    if (!proceed) {
                        toast({ title: 'تم إلغاء الاستعادة', description: 'لم يتم تغيير أي بيانات' });
                        e.target.value = '';
                        return;
                    }
                }
            }
            if (restoreBackupData(text)) {
                toast({ title: '✅ تم استعادة النسخة بنجاح', description: 'سيتم إعادة تحميل الصفحة الآن...' });
                setTimeout(() => window.location.reload(), 1500);
            } else {
                toast({ title: 'خطأ', description: 'ملف النسخة الاحتياطية غير صالح أو تالف — لم يتم تغيير أي بيانات', variant: 'destructive' });
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    // ─ Full SQLite backups (Electron desktop only) ─
    const electronBackups = isElectronBackupsAvailable();
    const [dbBackups, setDbBackups] = useState<ElectronBackupEntry[]>([]);
    const [backupBusy, setBackupBusy] = useState(false);

    const refreshDbBackups = async () => {
        if (!electronBackups) return;
        setDbBackups(await listElectronBackups());
    };

    useEffect(() => {
        refreshDbBackups();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleCreateDbBackup = async () => {
        setBackupBusy(true);
        const result = await createElectronBackup();
        setBackupBusy(false);
        if (result.success) {
            toast({ title: '✅ تم إنشاء نسخة قاعدة البيانات الكاملة' });
            refreshDbBackups();
        } else {
            toast({ title: 'فشل إنشاء النسخة', description: result.error || 'حاول مرة أخرى', variant: 'destructive' });
        }
    };

    const handleRestoreDbBackup = async (entry: ElectronBackupEntry) => {
        if (!canRestoreUsers) {
            toast({
                title: 'الاستعادة غير مسموحة',
                description: 'نسخة قاعدة البيانات الكاملة تحتوي على المستخدمين والصلاحيات، والاستعادة تحتاج صلاحية «المستخدمين».',
                variant: 'destructive',
            });
            return;
        }
        const proceed = await confirm({
            title: 'استعادة قاعدة البيانات الكاملة',
            message: `سيتم استبدال كل البيانات الحالية بمحتوى النسخة بتاريخ ${new Date(entry.createdAt).toLocaleString('ar-EG')}. البرنامج هيعمل إعادة تحميل بعد الاستعادة. هل تريد المتابعة؟`,
            confirmLabel: 'استعادة النسخة',
            danger: true,
        });
        if (!proceed) return;
        setBackupBusy(true);
        const result = await restoreElectronBackup(entry.filename);
        setBackupBusy(false);
        if (!result.success) {
            toast({ title: 'فشل الاستعادة', description: result.error || 'لم يتم تغيير أي بيانات', variant: 'destructive' });
        }
    };

    // ─ Monthly Reset ─
    const [resetSettings, setResetSettings] = useState(() => getMonthlyResetSettings());
    const [archive, setArchive] = useState<MonthlyArchiveEntry[]>(() => getMonthlyArchive());

    const handleSaveResetSettings = () => {
        saveMonthlyResetSettings(resetSettings);
        toast({ title: '✅ تم حفظ إعداد التصفير الشهري' });
    };

    const handleManualArchive = () => {
        archiveCurrentPeriod({ ...buildPeriodSnapshot(getMonthlyResetSettings().lastResetDate || undefined), note: 'تصفير يدوي من الإعدادات', archivedManually: true });
        setArchive(getMonthlyArchive());
        setResetSettings(getMonthlyResetSettings());
        toast({ title: '✅ تم حفظ الفترة الحالية في الأرشيف', description: 'الإحصائيات الحالية أُرشفت وستبدأ فترة جديدة.' });
    };

    return (
        <>
            {/* Backup Card */}
            <SectionCard icon={<Database className="h-5 w-5" />} title="النسخ الاحتياطي"
                desc="حماية بياناتك — النسخة تشمل كل معلومات قاعدة البيانات"
                color="bg-teal-100 text-teal-600 dark:bg-teal-900/30 dark:text-teal-400">
                <div className="space-y-4">
                    <div className="flex gap-2">
                        <button onClick={downloadManualBackup}
                            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white px-4 py-3 text-sm font-bold hover:bg-emerald-700 transition-all shadow-md">
                            <FileDown className="h-4 w-4" /> إنشاء نسخة احتياطية الآن
                        </button>
                        <label className="flex-1 cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm font-bold hover:bg-muted transition-all">
                            <FileUp className="h-4 w-4 text-blue-500" /> استعادة نسخة احتياطية
                            <input type="file" accept=".json" className="hidden" onChange={handleRestoreFile} />
                        </label>
                    </div>

                    <ToggleRow value={backupSettings.autoBackupEnabled}
                        onChange={v => setBackupSettings(s => ({ ...s, autoBackupEnabled: v }))}
                        label="النسخ الاحتياطي التلقائي" desc="حفظ تلقائي دوري بدون تدخل" />

                    {backupSettings.autoBackupEnabled && (
                        <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-4 animate-fade-in">
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">معدل الحفظ</label>
                                <select
                                    value={[1, 6, 12, 24].includes(backupSettings.intervalHours) ? backupSettings.intervalHours : 'custom'}
                                    onChange={e => {
                                        const val = e.target.value;
                                        setBackupSettings(s => ({ ...s, intervalHours: val === 'custom' ? 48 : Number(val) }));
                                    }} className={IC}>
                                    <option value={1}>كل ساعة</option>
                                    <option value={6}>كل 6 ساعات</option>
                                    <option value={12}>كل 12 ساعة</option>
                                    <option value={24}>يومياً</option>
                                    <option value="custom">مخصص...</option>
                                </select>
                            </div>
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">مجلد الحفظ</label>
                                <button onClick={handleChooseBackupDir}
                                    className="w-full flex items-center justify-center gap-2 rounded-xl border border-border px-3 py-2.5 text-sm font-medium hover:bg-muted transition-colors">
                                    <FolderOpen className="h-4 w-4 text-emerald-500" />
                                    {hasBackupDir ? 'تغيير المجلد' : 'تحديد مجلد'}
                                </button>
                                {hasBackupDir && <p className="mt-1.5 text-[10px] text-emerald-600 font-medium">✔️ المجلد محدد</p>}
                            </div>
                            <button onClick={handleSaveBackupSettings}
                                className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-all">
                                <HardDriveDownload className="h-4 w-4" /> حفظ الإعداد
                            </button>
                        </div>
                    )}
                </div>
            </SectionCard>

            {/* Full SQLite Backup Card — Electron only */}
            {electronBackups && (
                <SectionCard icon={<ShieldCheck className="h-5 w-5" />} title="نسخة قاعدة البيانات الكاملة"
                    desc="نسخة من ملف قاعدة البيانات كامل — تشمل كل الجداول وليس بيانات المتصفح فقط"
                    color="bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400">
                    <div className="space-y-3">
                        <button onClick={handleCreateDbBackup} disabled={backupBusy}
                            className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 text-white px-4 py-3 text-sm font-bold hover:bg-indigo-700 transition-all shadow-md disabled:opacity-60">
                            {backupBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <HardDriveDownload className="h-4 w-4" />}
                            إنشاء نسخة كاملة الآن
                        </button>
                        {dbBackups.length === 0 ? (
                            <p className="text-xs text-muted-foreground text-center py-2">لا توجد نسخ محفوظة بعد — النسخ التلقائي بيحفظ نسخة كل الفاصل الزمني المختار أعلاه.</p>
                        ) : (
                            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                                {dbBackups.map(entry => (
                                    <div key={entry.filename} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2">
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-foreground truncate">{new Date(entry.createdAt).toLocaleString('ar-EG')}</p>
                                            <p className="text-[10px] text-muted-foreground tabular-nums">{formatBackupSize(entry.sizeBytes)}</p>
                                        </div>
                                        <button onClick={() => handleRestoreDbBackup(entry)} disabled={backupBusy}
                                            className="shrink-0 flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-bold hover:bg-muted disabled:opacity-50">
                                            <RotateCcw className="h-3.5 w-3.5 text-blue-500" /> استعادة
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </SectionCard>
            )}

            {/* Monthly Reset Card */}
            <SectionCard icon={<CalendarClock className="h-5 w-5" />} title="التصفير الشهري"
                desc="أرشفة إحصائيات الشهر وبدء فترة جديدة"
                color="bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
                <div className="space-y-4">
                    <ToggleRow value={resetSettings.resetDay > 0}
                        onChange={v => setResetSettings(s => ({ ...s, resetDay: v ? 1 : 0 }))}
                        label="تفعيل التصفير التلقائي" desc="أرشفة إحصائيات الشهر الماضي تلقائياً" />

                    {resetSettings.resetDay > 0 && (
                        <div>
                            <label className="mb-1 block text-xs font-semibold text-muted-foreground">يوم التصفير</label>
                            <div className="flex items-center gap-3">
                                <input type="number" min={1} max={28} value={resetSettings.resetDay}
                                    onChange={e => setResetSettings(s => ({ ...s, resetDay: Math.min(28, Math.max(1, +e.target.value)) }))}
                                    className="w-20 text-center rounded-xl border border-input bg-background px-3 py-2.5 text-sm font-bold tabular-nums" />
                                <span className="text-xs text-muted-foreground">من كل شهر (1–28)</span>
                            </div>
                        </div>
                    )}

                    <div className="flex gap-2">
                        <button onClick={handleSaveResetSettings}
                            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-all">
                            <CalendarClock className="h-4 w-4" /> حفظ
                        </button>
                        <button onClick={handleManualArchive}
                            className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-bold hover:bg-muted transition-all">
                            <RotateCcw className="h-4 w-4 text-blue-500" /> أرشف الآن
                        </button>
                    </div>

                    {archive.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                                <Archive className="h-3.5 w-3.5" /> سجل الأرشيف ({archive.length} فترة)
                            </p>
                            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                                {archive.map((entry, i) => (
                                    <div key={entry.id} className="flex items-center justify-between rounded-lg border border-border/60 bg-muted/30 px-3 py-2">
                                        <div>
                                            <p className="text-xs font-bold text-foreground">#{i + 1} {entry.label}</p>
                                            <p className="text-[10px] text-muted-foreground">{entry.periodStart} → {entry.periodEnd}</p>
                                            {typeof entry.snapshot?.salesTotal === 'number' && (
                                                <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                                    {Number(entry.snapshot.salesCount || 0)} فاتورة • مبيعات {Number(entry.snapshot.salesTotal).toLocaleString('ar-EG')} • ربح {Number(entry.snapshot.salesProfit || 0).toLocaleString('ar-EG')} • مصروفات {Number(entry.snapshot.expensesTotal || 0).toLocaleString('ar-EG')}
                                                </p>
                                            )}
                                        </div>
                                        <span className="text-[9px] text-muted-foreground/60">{new Date(entry.archivedAt).toLocaleDateString('ar-EG')}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </SectionCard>
        </>
    );
}
