import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    createElectronBackup, formatBackupSize, isElectronBackupsAvailable,
    listElectronBackups, restoreElectronBackup,
} from '@/lib/electronBackups';

const setBridge = (invoke: ReturnType<typeof vi.fn> | null) => {
    (window as unknown as { electron?: unknown }).electron = invoke
        ? { ipcRenderer: { invoke } }
        : undefined;
};

afterEach(() => {
    setBridge(null);
});

describe('electronBackups', () => {
    it('reports unavailable without the Electron bridge', async () => {
        setBridge(null);
        expect(isElectronBackupsAvailable()).toBe(false);
        expect(await listElectronBackups()).toEqual([]);
        const result = await createElectronBackup();
        expect(result.success).toBe(false);
    });

    it('lists backups through backup:list', async () => {
        const invoke = vi.fn().mockResolvedValue([{ filename: 'auto_1.sqlite', createdAt: '2026-12-01T00:00:00Z', sizeBytes: 2048 }]);
        setBridge(invoke);
        expect(isElectronBackupsAvailable()).toBe(true);
        const list = await listElectronBackups();
        expect(invoke).toHaveBeenCalledWith('backup:list');
        expect(list[0].filename).toBe('auto_1.sqlite');
    });

    it('survives a broken bridge instead of throwing', async () => {
        setBridge(vi.fn().mockRejectedValue(new Error('ipc down')));
        expect(await listElectronBackups()).toEqual([]);
        const restore = await restoreElectronBackup('x.sqlite');
        expect(restore.success).toBe(false);
    });

    it('restores a named backup file', async () => {
        const invoke = vi.fn().mockResolvedValue({ success: true });
        setBridge(invoke);
        const result = await restoreElectronBackup('auto_1.sqlite');
        expect(invoke).toHaveBeenCalledWith('backup:restore', 'auto_1.sqlite');
        expect(result.success).toBe(true);
    });

    it('formats sizes for the settings list', () => {
        expect(formatBackupSize(0)).toBe('0 ك.ب');
        expect(formatBackupSize(2048)).toBe('2 ك.ب');
        expect(formatBackupSize(3 * 1024 * 1024)).toBe('3.0 م.ب');
    });
});
