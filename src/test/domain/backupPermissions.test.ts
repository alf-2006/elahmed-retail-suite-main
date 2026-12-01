import { describe, expect, it } from 'vitest';
import { backupContainsUsers, canRestoreBackup } from '@/domain/backupPermissions';

describe('backup restore permissions', () => {
    it('detects users in the native localStorage format', () => {
        expect(backupContainsUsers({ gx_users: '[]', gx_sales_v2: '[]' })).toBe(true);
        expect(backupContainsUsers({ gx_sales_v2: '[]' })).toBe(false);
    });

    it('detects users in the manifest format', () => {
        expect(backupContainsUsers({ manifest: {}, users: [] })).toBe(true);
    });

    it('ignores non-object payloads', () => {
        expect(backupContainsUsers(null)).toBe(false);
        expect(backupContainsUsers([])).toBe(false);
        expect(backupContainsUsers('gx_users')).toBe(false);
    });

    it('blocks restoring users without the users permission', () => {
        expect(canRestoreBackup({ gx_users: '[]' }, false)).toBe(false);
        expect(canRestoreBackup({ users: [] }, false)).toBe(false);
    });

    it('allows user backups with the users permission', () => {
        expect(canRestoreBackup({ gx_users: '[]' }, true)).toBe(true);
    });

    it('allows backups without users regardless of permission', () => {
        expect(canRestoreBackup({ gx_sales_v2: '[]' }, false)).toBe(true);
        expect(canRestoreBackup({ gx_sales_v2: '[]' }, true)).toBe(true);
    });
});
