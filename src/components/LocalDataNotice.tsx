// ============================================================
// Local data notice (web build only)
// ------------------------------------------------------------
// On the web build there is no API server: every record lives in
// this browser's localStorage. Keep a compact, persistent summary
// visible while allowing the full explanation to stay out of the way.
// ============================================================
import { useState } from 'react';
import { AlertTriangle, ChevronDown, Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { fullBackup } from '@/lib/backupRestore';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';

function isWebBuild(): boolean {
    return typeof window !== 'undefined' && !window.electron?.ipcRenderer;
}

export default function LocalDataNotice() {
    const { toast } = useToast();
    // A full backup contains every record (sales, users, financials), so only
    // owners / users allowed into Settings → Backup may download it.
    const { hasPermission } = useAuth();
    const canBackup = hasPermission('settings');
    const [detailsOpen, setDetailsOpen] = useState(false);

    if (!isWebBuild()) return null;

    const handleBackup = async () => {
        try {
            await fullBackup();
            toast({ title: 'تم تنزيل النسخة الاحتياطية', description: 'احفظ الملف في مكان آمن لنقله لأي جهاز آخر.' });
        } catch {
            toast({ title: 'تعذّر إنشاء النسخة الاحتياطية', description: 'جرّب من الإعدادات ← النسخ الاحتياطي.', variant: 'destructive' });
        }
    };

    return (
        <aside
            role="status"
            aria-labelledby="local-data-notice-title"
            className="no-print mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm"
        >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="flex min-w-0 items-center gap-2">
                    <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-600" />
                    <p id="local-data-notice-title" className="font-semibold leading-5 text-foreground">
                        بياناتك محفوظة على هذا المتصفح فقط
                    </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {canBackup ? (
                        <Button size="sm" variant="outline" onClick={handleBackup} className="h-8 px-2.5 text-xs">
                            <Download aria-hidden="true" className="h-3.5 w-3.5" />
                            خذ نسخة احتياطية
                        </Button>
                    ) : (
                        <span className="text-xs text-muted-foreground">النسخ الاحتياطي لصاحب النظام</span>
                    )}
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-expanded={detailsOpen}
                        aria-controls="local-data-notice-details"
                        onClick={() => setDetailsOpen(open => !open)}
                        className="h-8 px-2 text-xs"
                    >
                        {detailsOpen ? 'إخفاء التفاصيل' : 'لماذا؟'}
                        <ChevronDown aria-hidden="true" className={`h-3.5 w-3.5 transition-transform ${detailsOpen ? 'rotate-180' : ''}`} />
                    </Button>
                </div>
            </div>

            {detailsOpen && (
                <div id="local-data-notice-details" className="mt-2 border-t border-amber-500/25 pt-2 text-xs leading-5 text-muted-foreground">
                    <p>
                        لا يوجد خادم مرتبط بهذه النسخة؛ كل الأصناف والمبيعات والعملاء محفوظة داخل هذا المتصفح.
                        إذا مسحت بيانات المتصفح أو استخدمت جهازًا آخر فلن تجدها تلقائيًا.
                    </p>
                    <p className="mt-1">
                        احتفظ بنسخة دورية في مكان آمن. يمكنك تنزيلها الآن، أو فتح{' '}
                        <Link to="/settings" className="font-medium text-foreground underline underline-offset-2">
                            الإعدادات ← النسخ الاحتياطي
                        </Link>{' '}
                        لاستعادة ملف سابق.
                    </p>
                </div>
            )}
        </aside>
    );
}
