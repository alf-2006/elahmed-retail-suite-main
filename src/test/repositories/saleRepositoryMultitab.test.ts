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

  it('preserves historical receipt numbers when updating an existing sale', async () => {
    const { saveSale, getAllSales } = await import('@/repositories/saleRepository');
    const older = makeSale({ id: 'older', status: 'active' });
    const newer = makeSale({ id: 'newer', status: 'active' });
    // Historical/imported duplicates already exist; updates are not new receipts.
    setStorageItem(STORAGE_KEYS.SALES, [older, newer]);
    saveSale({ ...older, status: 'returned' });
    const saved = getAllSales();
    expect(saved.find((sale) => sale.id === 'older')?.status).toBe('returned');
    expect(saved.map((sale) => sale.invoiceNumber)).toEqual(['ACC-000001', 'ACC-000001']);
    expect(saved.find((sale) => sale.id === 'newer')?.status).toBe('active');
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBeNull();
  });

  it('keeps thirteen receipts distinct when the counter regresses but saved sales remain', async () => {
    const { saveSale, getAllSales } = await import('@/repositories/saleRepository');
    const { generateInvoiceNumber } = await import('@/services/saleService');
    for (let sequence = 1; sequence <= 13; sequence += 1) {
      if (sequence === 8) localStorage.setItem('gx_invoice_counter_sales', '1');
      saveSale(makeSale({ id: `receipt-${sequence}`, invoiceNumber: generateInvoiceNumber() }));
    }
    const saved = getAllSales();
    expect(saved).toHaveLength(13);
    expect(new Set(saved.map((sale) => sale.invoiceNumber)).size).toBe(13);
    expect(saved.find((sale) => sale.id === 'receipt-13')?.invoiceNumber).toBe('ACC-000013');
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('13');
  });

  it('ignores a stale lock left by a closed tab', async () => {
    localStorage.setItem('gx_sales_write_lock_v1', JSON.stringify({ token: 'dead', at: Date.now() - 60_000 }));
    const { saveSale, getAllSales } = await import('@/repositories/saleRepository');
    saveSale(makeSale({ id: 'x', invoiceNumber: 'ACC-000010' }));
    expect(getAllSales()).toHaveLength(1);
    expect(localStorage.getItem('gx_sales_write_lock_v1')).toBeNull();
  });
});
