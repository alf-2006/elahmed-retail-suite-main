import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import type { Sale } from '@/domain/types';

const makeSale = (overrides: Partial<Sale> = {}): Sale => ({
  id: 'sale-1',
  invoiceNumber: 'ACC-000001',
  date: '2026-12-02T10:00:00.000Z',
  items: [{ productId: 'prod-1', name: 'شاحن', qty: 1, price: 180, cost: 90, lineDiscount: 0 }],
  subtotal: 180,
  discount: 0,
  total: 180,
  totalCost: 90,
  grossProfit: 90,
  marginPct: 50,
  paymentMethod: 'cash',
  employee: 'كاشير',
  status: 'active',
  voidedAt: null,
  voidReason: null,
  voidedBy: null,
  ...overrides,
});

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
  Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
});

describe('saveSale under concurrent tabs', () => {
  it('keeps a sale written by another tab between read and write', async () => {
    const { saveSale, getAllSales } = await import('@/repositories/saleRepository');
    saveSale(makeSale({ id: 'a', invoiceNumber: 'ACC-000001' }));
    // تبويب تاني كتب فاتورته مباشرة في التخزين
    setStorageItem(STORAGE_KEYS.SALES, [
      ...getStorageItem<Sale[]>(STORAGE_KEYS.SALES, []),
      makeSale({ id: 'b', invoiceNumber: 'ACC-000002' }),
    ]);
    saveSale(makeSale({ id: 'c', invoiceNumber: 'ACC-000003' }));
    const ids = getAllSales().map((sale) => sale.id).sort();
    expect(ids).toEqual(['a', 'b', 'c']);
  });

  it('renumbers an invoice number that another tab already saved', async () => {
    const { saveSale, getAllSales } = await import('@/repositories/saleRepository');
    saveSale(makeSale({ id: 'a', invoiceNumber: 'ACC-000005' }));
    const dup = makeSale({ id: 'b', invoiceNumber: 'ACC-000005' });
    saveSale(dup);
    const saved = getAllSales();
    const numbers = saved.map((sale) => sale.invoiceNumber);
    expect(new Set(numbers).size).toBe(2);
    expect(dup.invoiceNumber).not.toBe('ACC-000005');
    expect(saved.find((sale) => sale.id === 'b')?.invoiceNumber).toBe(dup.invoiceNumber);
  });

  it('ignores a stale lock left by a closed tab', async () => {
    localStorage.setItem('gx_sales_write_lock_v1', JSON.stringify({ token: 'dead', at: Date.now() - 60_000 }));
    const { saveSale, getAllSales } = await import('@/repositories/saleRepository');
    saveSale(makeSale({ id: 'x', invoiceNumber: 'ACC-000010' }));
    expect(getAllSales()).toHaveLength(1);
    expect(localStorage.getItem('gx_sales_write_lock_v1')).toBeNull();
  });
});
