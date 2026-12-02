import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sale } from '@/domain/types';
import { STORAGE_KEYS } from '@/config';

const sale = (id: string, invoiceNumber: string, total: number): Sale => ({
  id, invoiceNumber, total, subtotal: total, discount: 0, totalCost: 60,
  grossProfit: total - 60, marginPct: 40, date: '2026-12-02T08:00:00.000Z',
  items: [{ productId: 'f07-product', name: 'F07 Synthetic', qty: 1, price: total, cost: 60, lineDiscount: 0 }],
  paymentMethod: 'cash', employee: 'F07', status: 'active', voidedAt: null, voidReason: null, voidedBy: null,
});

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  vi.resetModules();
  Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
});

describe('F07 bounded persistence acknowledgement (not historical-cause reproduction)', () => {
  it('merges legacy startup rows without replacing current sales or rewinding the sales counter', async () => {
    const current = sale('confirmed-first', 'ACC-000011', 15700);
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([current]));
    localStorage.setItem(STORAGE_KEYS.SALES_LEGACY, JSON.stringify([
      sale('confirmed-first', 'ACC-000001', 100), sale('older', 'ACC-000002', 200),
    ]));
    localStorage.setItem('gx_invoice_counter_sales', '11');
    const { runStorageMigrations } = await import('@/lib/storageMigration');
    runStorageMigrations();
    const rows: Sale[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES) || '[]');
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.id === current.id)).toEqual(current);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('11');
    const before = localStorage.getItem(STORAGE_KEYS.SALES);
    runStorageMigrations();
    expect(localStorage.getItem(STORAGE_KEYS.SALES)).toBe(before);
  });

  it('retains 15700 and twelve later sales through fresh module loads and startup migrations', async () => {
    for (let index = 1; index <= 13; index++) {
      vi.resetModules();
      const { runStorageMigrations } = await import('@/lib/storageMigration');
      runStorageMigrations();
      const { generateInvoiceNumber } = await import('@/services/saleService');
      const { saveSale, getAllSales } = await import('@/repositories/saleRepository');
      const number = generateInvoiceNumber();
      expect(number).toBe(`ACC-${String(index).padStart(6, '0')}`);
      saveSale(sale(`f07-${index}`, number, index === 1 ? 15700 : 100));
      const raw = localStorage.getItem(STORAGE_KEYS.SALES);
      expect(JSON.parse(raw || '[]')).toHaveLength(index);
      expect(getAllSales().find((row) => row.id === 'f07-1')?.total).toBe(15700);
      runStorageMigrations();
      expect(localStorage.getItem(STORAGE_KEYS.SALES)).toBe(raw);
      expect(localStorage.getItem('gx_invoice_counter_sales')).toBe(String(index));
    }
  });

  it('throws instead of acknowledging after all read-back verification attempts fail', async () => {
    const { saveSale } = await import('@/repositories/saleRepository');
    saveSale(sale('confirmed-first', 'ACC-000001', 15700));
    const before = localStorage.getItem(STORAGE_KEYS.SALES);
    const originalSet = localStorage.setItem;
    let attemptedSalesWrites = 0;
    // Fault injection only: model an unobservable/lost write, not a production
    // explanation for the historical report. No locks are bypassed or changed.
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.SALES) {
        attemptedSalesWrites++;
        return;
      }
      originalSet.call(localStorage, key, value);
    });
    expect(() => saveSale(sale('unconfirmed-second', 'ACC-000002', 100)))
      .toThrow(/تعذر تأكيد حفظ الفاتورة/);
    expect(attemptedSalesWrites).toBe(3);
    expect(localStorage.getItem(STORAGE_KEYS.SALES)).toBe(before);
  });

  it('still succeeds when a transient lost write is verified on a later attempt', async () => {
    const { saveSale } = await import('@/repositories/saleRepository');
    saveSale(sale('confirmed-first', 'ACC-000001', 15700));
    const originalSet = localStorage.setItem;
    let attemptedSalesWrites = 0;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.SALES && ++attemptedSalesWrites === 1) return;
      originalSet.call(localStorage, key, value);
    });
    expect(() => saveSale(sale('confirmed-second', 'ACC-000002', 100))).not.toThrow();
    const rows = JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES) || '[]');
    expect(rows.map((row: Sale) => row.id).sort()).toEqual(['confirmed-first', 'confirmed-second']);
    expect(rows.find((row: Sale) => row.id === 'confirmed-first').total).toBe(15700);
  });
});
