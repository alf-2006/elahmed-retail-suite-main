// ============================================================
// Backup restore — manifest format compatibility tests
// ============================================================

import { describe, it, expect, beforeEach } from 'vitest';
import { restoreBackupData, importManifestBackup } from '@/data/backupData';
import { STORAGE_KEYS } from '@/config';

function manifestBackup(overrides: Record<string, unknown> = {}) {
    return {
        manifest: {
            version: '1.0.0',
            createdAt: new Date().toISOString(),
            machineId: 'test',
            appVersion: '3.1.1',
            checksum: 'abc',
        },
        users: [{ id: 'u1', username: 'admin', role: 'owner' }],
        sales: [{ id: 's1', total: 42000 }],
        inventory: {
            MOBILES: [{ id: 'm1', name: 'iPhone 15 Pro Max', salePrice: 42000 }],
            WALLETS: [{ id: 'w1', name: 'الكاش', balance: 42000 }],
            CUSTOMERS: [{ id: 'c1', name: 'محمد حسن', phone: '01012345678' }],
        },
        settings: { APP_SETTINGS: { shopName: 'الأحمد' } },
        ...overrides,
    };
}

describe('backupData restore — manifest format', () => {
    beforeEach(() => localStorage.clear());

    it('maps raw inventory key names to the real versioned storage keys', () => {
        localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify({ id: 'u1' }));
        localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, 'token-123');

        const ok = restoreBackupData(JSON.stringify(manifestBackup()));
        expect(ok).toBe(true);

        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.MOBILES)!)).toHaveLength(1);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.WALLETS)!)).toHaveLength(1);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOMERS)!)).toHaveLength(1);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS)!)).toHaveLength(1);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES)!)).toHaveLength(1);
    });

    it('keeps the active login session and backup settings intact', () => {
        localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify({ id: 'u1' }));
        localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, 'token-123');
        localStorage.setItem('gx_backup_settings', JSON.stringify({ autoBackupEnabled: true, intervalHours: 6, lastBackupDate: null }));
        localStorage.setItem('gx_session_version', 'session-uuid-1');

        restoreBackupData(JSON.stringify(manifestBackup()));

        expect(localStorage.getItem(STORAGE_KEYS.AUTH_USER)).toBe(JSON.stringify({ id: 'u1' }));
        expect(localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)).toBe('token-123');
        expect(JSON.parse(localStorage.getItem('gx_backup_settings')!).autoBackupEnabled).toBe(true);
        expect(localStorage.getItem('gx_session_version')).toBe('session-uuid-1');
    });

    it('clears stale business data that is not part of the backup', () => {
        localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify([{ id: 'old' }]));
        restoreBackupData(JSON.stringify(manifestBackup({ inventory: {} })));
        expect(localStorage.getItem(STORAGE_KEYS.CUSTOMERS)).toBeNull();
    });

    it('writes raw string invoice counters without double-encoding', () => {
        importManifestBackup({ manifest: {}, invoice_counter: '42' });
        expect(localStorage.getItem(STORAGE_KEYS.INVOICE_COUNTER)).toBe('42');
    });

    it('returns false when the backup carries no restorable data', () => {
        expect(importManifestBackup({ manifest: {} })).toBe(false);
    });

    it('still restores legacy structured backups (mobiles[])', () => {
        const ok = restoreBackupData(JSON.stringify({ mobiles: [{ id: 'm2' }], customers: [{ id: 'c2' }] }));
        expect(ok).toBe(true);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.MOBILES)!)[0].id).toBe('m2');
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOMERS)!)[0].id).toBe('c2');
    });

    it('restores native localStorage dumps and keeps the session', () => {
        localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify({ id: 'u1' }));
        const dump = {
            [STORAGE_KEYS.MOBILES]: JSON.stringify([{ id: 'm3' }]),
        };
        expect(restoreBackupData(JSON.stringify(dump))).toBe(true);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.MOBILES)!)[0].id).toBe('m3');
        expect(localStorage.getItem(STORAGE_KEYS.AUTH_USER)).not.toBeNull();
    });
});
