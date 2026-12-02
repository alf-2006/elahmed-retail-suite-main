import { beforeEach, describe, expect, it } from 'vitest';
import { generateBackupData, isIncompleteNativeBackup } from '@/data/backupData';
import { STORAGE_KEYS } from '@/config';

describe('full-restore UI native completeness guard', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(STORAGE_KEYS.SALES, '[]');
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, '[]');
    localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, 'active-session');
    localStorage.setItem('gx_session_version', 'session');
    localStorage.setItem('gx_default_owner_password', 'local-secret');
  });
  it('accepts an actual generated full native backup despite excluded secrets and session', () => {
    expect(isIncompleteNativeBackup(JSON.parse(generateBackupData()))).toBe(false);
  });
  it('refuses an omitted section without touching any data', () => {
    const before = generateBackupData();
    expect(isIncompleteNativeBackup({ [STORAGE_KEYS.SALES]: '[]' })).toBe(true);
    expect(generateBackupData()).toBe(before);
  });
  it('checks key membership rather than only the number of keys', () => {
    expect(isIncompleteNativeBackup({ [STORAGE_KEYS.SALES]: '[]', gx_unknown: '[]' })).toBe(true);
  });
  it('does not misclassify structured legacy and manifest backups as native dumps', () => {
    expect(isIncompleteNativeBackup({ sales: [] })).toBe(false);
    expect(isIncompleteNativeBackup({ manifest: { partial: true }, sales: [] })).toBe(false);
    expect(isIncompleteNativeBackup(null)).toBe(false);
  });
});
