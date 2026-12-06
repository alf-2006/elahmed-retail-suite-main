import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { removeStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { SALE_RECOVERY_KEY } from '@/lib/saleWriteJournal';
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
      setStorageItem(STORAGE_KEYS.BATCHES, [{ id: 'batch-1', remainingQty: 1 }]);
      setStorageItem(STORAGE_KEYS.SALES, [{ id: 'old-sale' }, { id: 'new-sale' }]);
      setStorageItem(STORAGE_KEYS.STOCK_MOVEMENTS, [{ id: 'new-movement' }]);
      setStorageItem(STORAGE_KEYS.AUDIT_LOGS, [{ id: 'new-audit' }]);
      setStorageItem(STORAGE_KEYS.MOBILES, [{ id: 'mobile-1', quantity: 1 }]);
      setStorageItem(STORAGE_KEYS.WALLETS, [{ id: 'wallet_cash', balance: 250 }]);
      setStorageItem(STORAGE_KEYS.WALLET_TRANSACTIONS, [{ id: 'new-wallet-entry' }]);
    })).rejects.toThrow(/مساحة التخزين ممتلئة/);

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

  it('journals cart-key removal during checkout and restores it on failure', async () => {
    seed(STORAGE_KEYS.CURRENT_CART, [{ productId: 'draft', qty: 1 }]);
    const before = localStorage.getItem(STORAGE_KEYS.CURRENT_CART);

    await expect(withSaleStorageTransaction(cart, async () => {
      removeStorageItem(STORAGE_KEYS.CURRENT_CART);
      expect(localStorage.getItem(STORAGE_KEYS.CURRENT_CART)).toBeNull();
      throw new Error('checkout interrupted after cart cleanup');
    })).rejects.toThrow('checkout interrupted');

    expect(localStorage.getItem(STORAGE_KEYS.CURRENT_CART)).toBe(before);
  });

  it('does not let another tab cleanup the cart while a sale journal is active', () => {
    seed(STORAGE_KEYS.CURRENT_CART, [{ productId: 'draft', qty: 1 }]);
    seed(SALE_RECOVERY_KEY, { id: 'other-tab', entries: {} });

    removeStorageItem(STORAGE_KEYS.CURRENT_CART);

    expect(localStorage.getItem(STORAGE_KEYS.CURRENT_CART)).not.toBeNull();

    setStorageItem(STORAGE_KEYS.CURRENT_CART, [{ productId: 'other-tab', qty: 9 }]);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_CART)!)).toEqual([{ productId: 'draft', qty: 1 }]);
  });

  it('does not let a delayed tab write a protected sale key during another checkout', () => {
    seed(STORAGE_KEYS.SALES, [{ id: 'sale-a' }]);
    seed(SALE_RECOVERY_KEY, { id: 'checkout-b', keys: saleStorageKeys(cart), entries: {} });

    setStorageItem(STORAGE_KEYS.SALES, [{ id: 'stale-tab-write' }]);

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES)!)).toEqual([{ id: 'sale-a' }]);
  });

  it('allows ordinary draft persistence when no sale recovery journal exists', () => {
    setStorageItem(STORAGE_KEYS.CURRENT_CART, [{ productId: 'draft', qty: 2 }]);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_CART)!)).toEqual([{ productId: 'draft', qty: 2 }]);
  });

  it('retries when another tab wins the journal reservation race', async () => {
    const originalSetItem = localStorage.setItem.bind(localStorage);
    let injected = false;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      originalSetItem(key, value);
      if (key === SALE_RECOVERY_KEY && !injected) {
        injected = true;
        originalSetItem(SALE_RECOVERY_KEY, JSON.stringify({
          id: 'other-tab',
          keys: saleStorageKeys(cart),
          startedAt: Date.now(),
          entries: {},
        }));
        setTimeout(() => localStorage.removeItem(SALE_RECOVERY_KEY), 5);
      }
    });

    await expect(withSaleStorageTransaction(cart, async () => 'committed')).resolves.toBe('committed');
    expect(injected).toBe(true);
    expect(localStorage.getItem(SALE_RECOVERY_KEY)).toBeNull();
  });
});

describe('guarded recovery regressions', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
  });
  it('never deletes B sales or purchase batches when A fails after B writes', async () => {
    const { setStorageItem } = await import('@/lib/localStorageHelper');
    seed(STORAGE_KEYS.SALES, [{ id: 'old' }]);
    await expect(withSaleStorageTransaction(cart, async () => {
      setStorageItem(STORAGE_KEYS.SALES, [{ id: 'old' }, { id: 'A' }]);
      // An independent writer, not part of A's journal.
      seed(STORAGE_KEYS.SALES, [{ id: 'old' }, { id: 'A' }, { id: 'B' }]);
      seed(STORAGE_KEYS.BATCHES, [{ id: 'purchase-B', remainingQty: 10 }]);
      throw new Error('A failed');
    })).rejects.toThrow();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES)!)).toContainEqual({ id: 'B' });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.BATCHES)!)).toEqual([{ id: 'purchase-B', remainingQty: 10 }]);
  });
  it('retains current values if restoration continues failing and blocks reopened retries', async () => {
    const { setStorageItem } = await import('@/lib/localStorageHelper');
    seed(STORAGE_KEYS.SALES, [{ id: 'old' }]);
    const set = localStorage.setItem.bind(localStorage);
    await expect(withSaleStorageTransaction(cart, async () => {
      setStorageItem(STORAGE_KEYS.SALES, [{ id: 'old' }, { id: 'A' }]);
      vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
        if (key === STORAGE_KEYS.SALES) throw new DOMException('full', 'QuotaExceededError');
        set(key, value);
      });
      throw new Error('A failed');
    })).rejects.toThrow();
    expect(localStorage.getItem(STORAGE_KEYS.SALES)).not.toBeNull();
    vi.restoreAllMocks();
    vi.resetModules();
    const reopened = await import('@/services/saleTransaction');
    const retry = vi.fn();
    await expect(reopened.withSaleStorageTransaction(cart, retry)).rejects.toThrow(/مراجعة|محاولة/);
    expect(retry).not.toHaveBeenCalled();
  });
});
