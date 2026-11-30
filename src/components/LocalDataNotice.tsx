// ============================================================
// Local data notice (web build only)
// ------------------------------------------------------------
// On the web build there is no API server: every record lives in
// this browser's localStorage. Show a one-time, dismissible notice
// so users know their data is device-bound and take backups.
// ============================================================
import { useState } from 'react';
import { AlertTriangle, Download, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { fullBackup } from '@/lib/backupRestore';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';

const DISMISS_KEY = 'elahmed_local_notice_dismissed';

function isWebBuild(): boolean {
    return typeof window !== 'undefined' && !window.electron?.ipcRenderer;
}

export default function LocalDataNotice() {
    const { toast } = useToast();
    // A full backup contains every record (sales, users, financials), so only
    // owners / users allowed into Settings → Backup may download it.
    const { hasPermission } = useAuth();
    const canBackup = hasPermission('settings');
    const [visible, setVisible] = useState<boolean>(() => {
        if (!isWebBuild()) return false;
        try {
            return localStorage.getItem(DISMISS_KEY) !== '1';
        } catch {
            return true;
        }
    });

    if (!visible) return null;

    const dismiss = () => {
        try {
            localStorage.setItem(DISMISS_KEY, '1');
        } catch {
            // ignore quota/private-mode errors — the notice just reappears next time
        }
        setVisible(false);
    };

    const handleBackup = async () => {
        try {
            await fullBackup();
            toast({ title: 'تم تنزيل النسخة الاحتياطية', description: 'احفظ الملف في مكان آمن لنقله لأي جهاز آخر.' });
        } catch {
            toast({ title: 'تعذّر إنشاء النسخة الاحتياطية', description: 'جرّب من الإعدادات ← النسخ الاحتياطي.', variant: 'destructive' });
        }
    };

    return (
        <div
            role="status"
            className="no-print mb-4 flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm md:flex-row md:items-center md:justify-between"
        >
            <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
                <div className="space-y-1">
                    <p className="font-semibold text-foreground">نسخة الويب تحفظ البيانات على هذا المتصفح فقط</p>
                    <p className="text-muted-foreground">
                        لا يوجد خادم مرتبط بهذه النسخة، فكل الأصناف والمبيعات والعملاء محفوظة داخل هذا المتصفح.
                        لو مسحت بيانات المتصفح أو استخدمت جهازًا آخر لن تجدها. نزّل نسخة احتياطية بشكل دوري
                        من <Link to="/settings" className="underline underline-offset-2">الإعدادات ← النسخ الاحتياطي</Link>.
                    </p>
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                {canBackup ? (
                    <Button size="sm" variant="outline" onClick={handleBackup}>
                        <Download className="me-2 h-4 w-4" />
                        تنزيل نسخة احتياطية
                    </Button>
                ) : (
                    <p className="text-xs text-muted-foreground">
                        النسخة الاحتياطية متاحة لصاحب النظام فقط
                    </p>
                )}
                <Button size="sm" variant="ghost" onClick={dismiss} aria-label="إخفاء التنبيه">
                    <X className="h-4 w-4" />
                </Button>
            </div>
        </div>
    );
}
