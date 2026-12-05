import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restoreBackupData } from '@/data/backupData';
import { createBackup, verifyBackupChecksum } from '@/lib/backupRestore';
import { STORAGE_KEYS } from '@/config';

const key = STORAGE_KEYS;

function put(storageKey: string, value: unknown): void {
  localStorage.setItem(storageKey, JSON.stringify(value));
}

function read<T>(storageKey: string): T | null {
  const raw = localStorage.getItem(storageKey);
  return raw === null ? null : JSON.parse(raw) as T;
}

function seedBusinessData(): void {
  localStorage.clear();
  put(key.USERS, [{ id: 'user-1', username: 'admin' }]);
  put(key.SALES, [{ id: 'sale-1', total: 125 }]);
  put(key.CUSTOMERS, [{ id: 'customer-1', name: 'قديم' }]);
  put(key.WALLETS, [{ id: 'wallet-1', balance: 125 }]);
  put(key.APP_SETTINGS, { companyName: 'GLEAMEX', currency: 'EGP' });
  put(key.AUTH_USER, { id: 'session-user' });
  localStorage.setItem(key.AUTH_TOKEN, 'session-token');
  put(key.BACKUP_SETTINGS, { autoBackupEnabled: true, intervalHours: 6, lastBackupDate: null });
}

describe('user backup restore defensive regression', () => {
  beforeEach(seedBusinessData);
  afterEach(() => vi.restoreAllMocks());

  it('round-trips a full backup after a clear and preserves business keys/checksum', async () => {
    const originalSales = read<unknown[]>(key.SALES);
    const originalCustomers = read<unknown[]>(key.CUSTOMERS);
    const backup = await createBackup();
    await expect(verifyBackupChecksum(backup)).resolves.toEqual({ ok: true });

    localStorage.clear();
    expect(restoreBackupData(JSON.stringify(backup))).toBe(true);

    expect(read<unknown[]>(key.SALES)).toEqual(originalSales);
    expect(read<unknown[]>(key.CUSTOMERS)).toEqual(originalCustomers);
    expect(read<unknown[]>(key.WALLETS)).toEqual([{ id: 'wallet-1', balance: 125 }]);
    expect(localStorage.getItem(key.AUTH_TOKEN)).toBeNull();
  });

  it('rejects invalid JSON and malformed declared nested sections without mutation', () => {
    const before = localStorage.getItem(key.SALES);
    expect(restoreBackupData('{not-json')).toBe(false);
    expect(restoreBackupData(JSON.stringify({
      manifest: { version: '1.0.0', partial: false },
      users: [{ id: 'new-user' }],
      inventory: { MOBILES: { id: 'not-an-array' } },
    }))).toBe(false);
    expect(localStorage.getItem(key.SALES)).toBe(before);
    expect(read<unknown[]>(key.USERS)).toEqual([{ id: 'user-1', username: 'admin' }]);
  });

  it('merges partial backups but replaces omitted business keys for full backups', () => {
    expect(restoreBackupData(JSON.stringify({
      manifest: { version: '1.0.0', partial: true },
      sales: [{ id: 'sale-2', total: 200 }],
    }))).toBe(true);
    expect(read<unknown[]>(key.SALES)).toEqual([{ id: 'sale-2', total: 200 }]);
    expect(read<unknown[]>(key.CUSTOMERS)).toEqual([{ id: 'customer-1', name: 'قديم' }]);

    expect(restoreBackupData(JSON.stringify({
      manifest: { version: '1.0.0', partial: false },
      sales: [{ id: 'sale-3', total: 300 }],
    }))).toBe(true);
    expect(read<unknown[]>(key.SALES)).toEqual([{ id: 'sale-3', total: 300 }]);
    expect(localStorage.getItem(key.CUSTOMERS)).toBeNull();
    expect(localStorage.getItem(key.APP_SETTINGS)).toBe(JSON.stringify({ companyName: 'GLEAMEX', currency: 'EGP' }));
  });

  it('rolls back every business key when a restore write fails', () => {
    const before = new Map<string, string | null>([
      [key.SALES, localStorage.getItem(key.SALES)],
      [key.CUSTOMERS, localStorage.getItem(key.CUSTOMERS)],
      [key.WALLETS, localStorage.getItem(key.WALLETS)],
    ]);
    const originalSetItem = localStorage.setItem.bind(localStorage);
    let failed = false;
    vi.spyOn(localStorage, 'setItem').mockImplementation((storageKey: string, value: string) => {
      if (storageKey === key.WALLETS && !failed) {
        failed = true;
        throw new DOMException('quota', 'QuotaExceededError');
      }
      originalSetItem(storageKey, value);
    });

    expect(restoreBackupData(JSON.stringify({
      manifest: { version: '1.0.0', partial: false },
      sales: [{ id: 'new-sale' }],
      inventory: {
        CUSTOMERS: [{ id: 'new-customer' }],
        WALLETS: [{ id: 'new-wallet' }],
      },
    }))).toBe(false);

    vi.restoreAllMocks();
    for (const [storageKey, value] of before) {
      expect(localStorage.getItem(storageKey)).toBe(value);
    }
  });

  it('preserves session, backup settings, and app settings across a full restore', () => {
    expect(restoreBackupData(JSON.stringify({
      manifest: { version: '1.0.0', partial: false },
      sales: [{ id: 'restored-sale' }],
    }))).toBe(true);
    expect(localStorage.getItem(key.AUTH_USER)).toBe(JSON.stringify({ id: 'session-user' }));
    expect(localStorage.getItem(key.AUTH_TOKEN)).toBe('session-token');
    expect(localStorage.getItem(key.BACKUP_SETTINGS)).toBe(JSON.stringify({ autoBackupEnabled: true, intervalHours: 6, lastBackupDate: null }));
    expect(localStorage.getItem(key.APP_SETTINGS)).toBe(JSON.stringify({ companyName: 'GLEAMEX', currency: 'EGP' }));
  });
});
