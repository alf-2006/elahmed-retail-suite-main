import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import type { CartItem } from '@/domain/types';
import { saleStorageKeys, withSaleStorageTransaction } from '@/services/saleTransaction';

const product = {
  id: 'mobile-1',
  name: 'هاتف اختبار',
  model: 'T-1',
  barcode: 'T-1',
  category: 'موبايلات',
  source: 'mobile' as const,
  condition: 'new' as const,
  supplier: '',
  costPrice: 100,
  sellingPrice: 150,
  quantity: 2,
  minimumMarginPct: 0,
  createdAt: '2026-12-02T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  deletedAt: null,
};

const cart: CartItem[] = [{ product, qty: 1, lineDiscount: 0 }];

function seed(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function readRaw(keys: readonly string[]): Record<string, string | null> {
  return Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)]));
}

describe('sale storage transaction', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
  });

  it.each([
    [STORAGE_KEYS.STOCK_MOVEMENTS, 'stock persistence'],
    [STORAGE_KEYS.WALLET_TRANSACTIONS, 'wallet persistence'],
  ])('rolls back FIFO, sale, stock, audit, product, and wallet writes when quota fails during %s', async (failureKey, stage) => {
    const keys = saleStorageKeys(cart);
    seed(STORAGE_KEYS.BATCHES, [{ id: 'batch-1', remainingQty: 2 }]);
    seed(STORAGE_KEYS.SALES, [{ id: 'old-sale' }]);
    seed(STORAGE_KEYS.STOCK_MOVEMENTS, [{ id: 'old-movement' }]);
    seed(STORAGE_KEYS.AUDIT_LOGS, [{ id: 'old-audit' }]);
    seed(STORAGE_KEYS.WALLETS, [{ id: 'wallet_cash', balance: 100 }]);
    seed(STORAGE_KEYS.WALLET_TRANSACTIONS, [{ id: 'old-wallet-entry' }]);
    seed(STORAGE_KEYS.MOBILES, [{ id: 'mobile-1', quantity: 2 }]);
    const before = readRaw(keys);

    const originalSetItem = localStorage.setItem.bind(localStorage);
    let failWrite = true;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key: string, value: string) => {
      if (key === failureKey && failWrite) {
        failWrite = false;
        const error = new Error('origin quota exhausted');
        Object.defineProperty(error, 'name', { value: 'QuotaExceededError' });
        throw error;
      }
      originalSetItem(key, value);
    });

    await expect(withSaleStorageTransaction(cart, async () => {
      seed(STORAGE_KEYS.BATCHES, [{ id: 'batch-1', remainingQty: 1 }]);
      seed(STORAGE_KEYS.SALES, [{ id: 'old-sale' }, { id: 'new-sale' }]);
      seed(STORAGE_KEYS.STOCK_MOVEMENTS, [{ id: 'new-movement' }]);
      seed(STORAGE_KEYS.AUDIT_LOGS, [{ id: 'new-audit' }]);
      seed(STORAGE_KEYS.MOBILES, [{ id: 'mobile-1', quantity: 1 }]);
      seed(STORAGE_KEYS.WALLETS, [{ id: 'wallet_cash', balance: 250 }]);
      seed(STORAGE_KEYS.WALLET_TRANSACTIONS, [{ id: 'new-wallet-entry' }]);
    })).rejects.toThrow(`origin quota exhausted`);

    expect(readRaw(keys)).toEqual(before);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.BATCHES) ?? 'null')).toEqual([{ id: 'batch-1', remainingQty: 2 }]);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.WALLET_TRANSACTIONS) ?? 'null')).toEqual([{ id: 'old-wallet-entry' }]);
    expect(stage).toMatch(/persistence/);
  });

  it('does not include unrelated application keys in the rollback scope', () => {
    const keys = saleStorageKeys(cart);
    expect(keys).toContain(STORAGE_KEYS.MOBILES);
    expect(keys).not.toContain(STORAGE_KEYS.CUSTOMERS);
    expect(keys).not.toContain(STORAGE_KEYS.RETURNS);
  });
});
