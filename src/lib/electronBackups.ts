// ============================================================
// Electron Backups — نسخ SQLite كاملة (تعمل فقط داخل نسخة الديسكتوب)
// ============================================================
export interface ElectronBackupEntry {
    filename: string;
    createdAt: string;
    sizeBytes: number;
}

type BackupResult = { success: boolean; backup?: ElectronBackupEntry; error?: string; reason?: string };

function getBridge() {
    if (typeof window === 'undefined') return null;
    return window.electron?.ipcRenderer ?? null;
}

export function isElectronBackupsAvailable(): boolean {
    return !!getBridge();
}

export async function listElectronBackups(): Promise<ElectronBackupEntry[]> {
    const bridge = getBridge();
    if (!bridge) return [];
    try {
        const result = await bridge.invoke('backup:list');
        return Array.isArray(result) ? (result as ElectronBackupEntry[]) : [];
    } catch (err) {
        console.error('[Backup] list failed', err);
        return [];
    }
}

export async function createElectronBackup(): Promise<BackupResult> {
    const bridge = getBridge();
    if (!bridge) return { success: false, error: 'النسخ الكامل متاح داخل نسخة الديسكتوب فقط' };
    try {
        return (await bridge.invoke('backup:runNow')) as BackupResult;
    } catch (err) {
        return { success: false, error: err instanceof Error ? err.message : 'فشل إنشاء النسخة' };
    }
}

export async function restoreElectronBackup(filename: string): Promise<BackupResult> {
    const bridge = getBridge();
    if (!bridge) return { success: false, error: 'الاستعادة الكاملة متاحة داخل نسخة الديسكتوب فقط' };
    try {
        return (await bridge.invoke('backup:restore', filename)) as BackupResult;
    } catch (err) {
        return { success: false, error: err instanceof Error ? err.message : 'فشل استعادة النسخة' };
    }
}

export function formatBackupSize(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 ك.ب';
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
    return `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;
}
