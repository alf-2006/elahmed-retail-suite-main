import { describe, it, expect, beforeEach } from 'vitest';
import { generateBackupData } from '@/data/backupData';

describe('backup export never leaks credentials', () => {
    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('gx_sales_v2', JSON.stringify([{ id: 's1' }]));
        localStorage.setItem('gx_users', JSON.stringify([{ id: 'u1', username: 'admin' }]));
        localStorage.setItem('gx_recovery_code_v1', 'MASTER-1234');
        localStorage.setItem('gx_default_owner_password', 'secret');
        localStorage.setItem('gx_auth_token', 'token');
        localStorage.setItem('gx_session_version', 'v1');
        localStorage.setItem('gx_session_ts', '123');
    });

    it('keeps business data but drops recovery code, owner password and session keys', () => {
        const parsed = JSON.parse(generateBackupData()) as Record<string, string>;
        expect(parsed['gx_sales_v2']).toBeDefined();
        expect(parsed['gx_users']).toBeDefined();
        expect(parsed['gx_recovery_code_v1']).toBeUndefined();
        expect(parsed['gx_default_owner_password']).toBeUndefined();
        expect(parsed['gx_auth_token']).toBeUndefined();
        expect(parsed['gx_session_version']).toBeUndefined();
        expect(parsed['gx_session_ts']).toBeUndefined();
        expect(JSON.stringify(parsed)).not.toContain('MASTER-1234');
    });
});
