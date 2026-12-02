import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PURCHASE_RETURN_JOURNAL, commitPurchaseReturnStorage, recoverPurchaseReturnStorage, purchaseReturnStorageRaw } from '@/lib/purchaseReturnStorage';
import { getStorageItem } from '@/lib/localStorageHelper';
import { generateBackupData, restoreBackupData } from '@/data/backupData';
import { createBackup, restoreBackup } from '@/lib/backupRestore';
import { STORAGE_KEYS as K } from '@/config';
beforeEach(() => { vi.restoreAllMocks(); localStorage.clear(); delete window.electron; });
describe('purchase return durable web storage', () => {
  it('a crashed partial write is invisible to readers and recovery restores the old snapshot', () => {
    localStorage.setItem(K.BATCHES, '[{"id":"b","remainingQty":1}]');
    localStorage.setItem(K.PURCHASE_RETURNS, '[{"id":"partial"}]');
    localStorage.setItem(PURCHASE_RETURN_JOURNAL, JSON.stringify({ version: 1, before: [[K.BATCHES, '[{"id":"b","remainingQty":3}]'], [K.PURCHASE_RETURNS, null]] }));
    expect(getStorageItem(K.BATCHES, [])).toEqual([{ id: 'b', remainingQty: 3 }]);
    expect(getStorageItem(K.PURCHASE_RETURNS, [])).toEqual([]);
    const backup = JSON.parse(generateBackupData());
    expect(backup[K.BATCHES]).toBe('[{"id":"b","remainingQty":3}]');
    expect(backup).not.toHaveProperty(PURCHASE_RETURN_JOURNAL);
    expect(backup).not.toHaveProperty(K.PURCHASE_RETURNS);
    recoverPurchaseReturnStorage();
    expect(localStorage.getItem(K.PURCHASE_RETURNS)).toBeNull();
    expect(localStorage.getItem(PURCHASE_RETURN_JOURNAL)).toBeNull();
    expect(JSON.parse(localStorage.getItem(K.BATCHES)!)[0].remainingQty).toBe(3);
  });
  it('failed rollback retains the durable before-image and later recovery can finish', () => {
    localStorage.setItem(K.BATCHES, '["old"]');
    localStorage.setItem(K.PURCHASE_RETURNS, '[]');
    const original = localStorage.setItem.bind(localStorage);
    let failRollback = false;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === K.PURCHASE_RETURNS && value !== '[]') { failRollback = true; throw new Error('write failed'); }
      if (key === K.BATCHES && failRollback) throw new Error('rollback failed');
      original(key, value);
    });
    expect(() => commitPurchaseReturnStorage([[K.BATCHES, ['new']], [K.PURCHASE_RETURNS, [{ id: 'new' }]]])).toThrow('سجل الاسترجاع');
    expect(localStorage.getItem(PURCHASE_RETURN_JOURNAL)).not.toBeNull();
    expect(purchaseReturnStorageRaw(K.BATCHES)).toBe('["old"]');
    expect(JSON.parse(generateBackupData())[K.BATCHES]).toBe('["old"]');
    vi.restoreAllMocks();
    recoverPurchaseReturnStorage();
    expect(localStorage.getItem(K.BATCHES)).toBe('["old"]');
    expect(localStorage.getItem(K.PURCHASE_RETURNS)).toBe('[]');
  });
  it('a web native backup round-trip keeps return links and all accounting/stock legs', () => {
    const entries = [[K.PURCHASE_RETURNS, [{ id: 'r', purchaseInvoiceId: 'i', supplierDebtReduction: 200 }]], [K.PURCHASE_INVOICES, [{ id: 'i', remaining: 100, items: [{ batchIds: ['b'] }] }]], [K.BATCHES, [{ id: 'b', remainingQty: 1 }]], [K.MOBILE_ACCESSORIES, [{ id: 'p', quantity: 1 }]], [K.SUPPLIERS, [{ id: 's', balance: 100 }]], [K.SUPPLIER_TRANSACTIONS, [{ id: 'ledger', type: 'return', amount: 200 }]], [K.WALLETS, [{ id: 'w' }]], [K.WALLET_TRANSACTIONS, [{ id: 'refund', reference: 'r', amount: 20 }]]] as Array<[string, unknown]>;
    for (const [key, value] of entries) localStorage.setItem(key, JSON.stringify(value));
    const backup = generateBackupData(); localStorage.clear();
    expect(restoreBackupData(backup)).toBe(true);
    for (const [key, value] of entries) expect(JSON.parse(localStorage.getItem(key)!)).toEqual(value);
  });
  it('partial manifest backups still include complete return closure', async () => {
    const keys = [K.PURCHASE_RETURNS, K.PURCHASE_INVOICES, K.BATCHES, K.MOBILE_ACCESSORIES, K.SUPPLIERS, K.SUPPLIER_TRANSACTIONS, K.WALLETS, K.WALLET_TRANSACTIONS];
    for (const key of keys) localStorage.setItem(key, JSON.stringify([{ id: key }]));
    const backup = await createBackup({ partial: true, includeAllData: false });
    localStorage.clear();
    const result = await restoreBackup(backup);
    expect(result.success).toBe(true);
    for (const key of keys) expect(JSON.parse(localStorage.getItem(key)!)).toEqual([{ id: key }]);
  });
});
