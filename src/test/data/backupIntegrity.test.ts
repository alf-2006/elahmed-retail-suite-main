// ============================================================
// Backup integrity — completeness, checksum, partial and atomic restore
// ============================================================
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { restoreBackupData } from '@/data/backupData';
import { createBackup, verifyBackupChecksum } from '@/lib/backupRestore';

function manifest(overrides: Record<string, unknown> = {}) {
    return {
        manifest: {
            version: '1.0.0',
            createdAt: new Date().toISOString(),
            machineId: 'test',
            appVersion: '3.1.1',
            checksum: 'unused',
            partial: false,
        },
        sales: [{ id: 's1', total: 100 }],
        inventory: { CUSTOMERS: [{ id: 'c1' }] },
        ...overrides,
    };
}

describe('createBackup completeness', () => {
    beforeEach(() => localStorage.clear());

    it('includes every gx_ section by default, not just the hard-coded list', async () => {
        localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify([{ id: 'c1', name: 'محمد' }]));
        localStorage.setItem(STORAGE_KEYS.INSTALLMENTS, JSON.stringify([{ id: 'i1', customerId: 'c1' }]));
        localStorage.setItem(STORAGE_KEYS.PARTNERS, JSON.stringify([{ id: 'p1', share: 30 }]));

        const backup = await createBackup();

        expect(backup.inventory!.CUSTOMERS).toEqual([{ id: 'c1', name: 'محمد' }]);
        expect(backup.inventory!.INSTALLMENTS).toEqual([{ id: 'i1', customerId: 'c1' }]);
        expect(backup[STORAGE_KEYS.PARTNERS]).toEqual([{ id: 'p1', share: 30 }]);
        expect(backup.manifest.partial).toBe(false);
    });

    it('keeps quick/partial backups narrow and marks them as partial', async () => {
        localStorage.setItem(STORAGE_KEYS.PARTNERS, JSON.stringify([{ id: 'p1' }]));
        const backup = await createBackup({ partial: true });
        expect(backup.manifest.partial).toBe(true);
        expect(backup[STORAGE_KEYS.PARTNERS]).toBeUndefined();
    });

    it('never exports the recovery code or active session', async () => {
        localStorage.setItem('gx_recovery_code_v1', JSON.stringify({ code: 'SECRET' }));
        localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, 'token');
        const backup = await createBackup();
        expect(backup['gx_recovery_code_v1']).toBeUndefined();
        expect(backup[STORAGE_KEYS.AUTH_TOKEN]).toBeUndefined();
    });
});

describe('verifyBackupChecksum', () => {
    beforeEach(() => localStorage.clear());

    it('accepts an untouched backup', async () => {
        localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([{ id: 's1', total: 50 }]));
        const backup = await createBackup();
        await expect(verifyBackupChecksum(backup)).resolves.toEqual({ ok: true });
    });

    it('rejects a backup whose data was edited after creation', async () => {
        localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([{ id: 's1', total: 50 }]));
        const backup = await createBackup();
        (backup.sales as Array<Record<string, unknown>>)[0].total = 1;
        const result = await verifyBackupChecksum(backup);
        expect(result.ok).toBe(false);
        expect(result.reason).toContain('بصمة');
    });

    it('rejects a file with no checksum at all', async () => {
        const result = await verifyBackupChecksum(manifest() as never);
        expect(result.ok).toBe(false);
    });
});

describe('restore atomicity and partial restore', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => vi.restoreAllMocks());

    it('rolls back every key when a write fails halfway (quota)', () => {
        localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify([{ id: 'old-c' }]));
        localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([{ id: 'old-s' }]));
        localStorage.setItem(STORAGE_KEYS.WALLETS, JSON.stringify([{ id: 'old-w' }]));

        const original = localStorage.setItem.bind(localStorage);
        let failures = 0;
        vi.spyOn(localStorage, 'setItem').mockImplementation((key: string, value: string) => {
            if (key === STORAGE_KEYS.WALLETS && failures === 0) {
                failures++;
                throw new DOMException('quota', 'QuotaExceededError');
            }
            original(key, value);
        });

        const ok = restoreBackupData(JSON.stringify(manifest({
            inventory: {
                CUSTOMERS: [{ id: 'new-c' }],
                WALLETS: [{ id: 'new-w' }],
            },
        })));

        expect(ok).toBe(false);
        vi.restoreAllMocks();
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOMERS)!)[0].id).toBe('old-c');
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES)!)[0].id).toBe('old-s');
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.WALLETS)!)[0].id).toBe('old-w');
    });

    it('a partial backup overwrites what it has and keeps everything else', () => {
        localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify([{ id: 'keep-me' }]));
        localStorage.setItem(STORAGE_KEYS.PARTNERS, JSON.stringify([{ id: 'keep-partner' }]));
        localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([{ id: 'old-sale' }]));

        const ok = restoreBackupData(JSON.stringify(manifest({
            manifest: { ...manifest().manifest, partial: true },
            inventory: {},
        })));

        expect(ok).toBe(true);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES)!)[0].id).toBe('s1');
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOMERS)!)[0].id).toBe('keep-me');
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.PARTNERS)!)[0].id).toBe('keep-partner');
    });

    it('a full backup still replaces the whole business data set', () => {
        localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify([{ id: 'stale' }]));
        restoreBackupData(JSON.stringify(manifest({ inventory: {} })));
        expect(localStorage.getItem(STORAGE_KEYS.CUSTOMERS)).toBeNull();
    });
});
