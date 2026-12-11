import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sale } from '@/domain/types';
import { STORAGE_KEYS } from '@/config';

/**
 * F-07 historical-sequence regression.
 *
 * The original report (findings register, line 9) described: seven invoices
 * all numbered ACC-000001, a 15,700 sale missing while the counter read 1,
 * returns landing on the wrong receipt in 6 of 7 cases, and invoice 13
 * repeating ACC-000005 already used by invoice 11.
 *
 * This test replays that exact sequence shape against the current code:
 * eleven ordinary sales, then the invoice counter key disappears (the
 * restore-into-a-fresh-profile condition reproduced in PR #269), then the
 * 15,700 sale and a thirteenth sale. Numbering must continue from the
 * committed high-water mark, the 15,700 row must survive migrations and a
 * fresh module load, and ACC-000005 must exist exactly once.
 */
const sale = (id: string, invoiceNumber: string, total: number): Sale => ({
  id, invoiceNumber, total, subtotal: total, discount: 0, totalCost: 60,
  grossProfit: total - 60, marginPct: 40, date: '2026-12-11T08:00:00.000Z',
  items: [{ productId: 'f07-historical-product', name: 'F07 Historical', qty: 1, price: total, cost: 60, lineDiscount: 0 }],
  paymentMethod: 'cash', employee: 'F07', status: 'active', voidedAt: null, voidReason: null, voidedBy: null,
});

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  vi.resetModules();
  Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
});

describe('F-07 historical sequence: counter loss must not rewind numbering or drop the 15,700 sale', () => {
  it('continues at ACC-000012 after the counter key disappears, keeps 15,700, and never repeats ACC-000005', async () => {
    const { generateInvoiceNumber } = await import('@/services/saleService');
    const { saveSale, getAllSales } = await import('@/repositories/saleRepository');
    const { runStorageMigrations } = await import('@/lib/storageMigration');

    // Eleven ordinary sales, numbered by the real generator.
    for (let index = 1; index <= 11; index += 1) {
      const number = generateInvoiceNumber();
      expect(number).toBe(`ACC-${String(index).padStart(6, '0')}`);
      saveSale(sale(`f07-hist-${index}`, number, 100));
    }
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('11');

    // Restore-into-a-fresh-profile condition: the renderer counter is gone
    // while the committed sales remain. Startup migrations must not rewind
    // numbering back to ACC-000001 or replace the committed rows.
    localStorage.removeItem('gx_invoice_counter_sales');
    runStorageMigrations();
    expect(getAllSales()).toHaveLength(11);

    // The 15,700 sale must take the next number after the committed
    // high-water mark, not ACC-000001.
    const bigNumber = generateInvoiceNumber();
    expect(bigNumber).toBe('ACC-000012');
    saveSale(sale('f07-hist-12', bigNumber, 15700));

    // The thirteenth sale must not repeat ACC-000005 (the historical
    // invoice-13 collision with invoice 11's range).
    const thirteenthNumber = generateInvoiceNumber();
    expect(thirteenthNumber).toBe('ACC-000013');
    saveSale(sale('f07-hist-13', thirteenthNumber, 100));

    const rows = getAllSales();
    expect(rows).toHaveLength(13);
    const numbers = rows.map((row) => row.invoiceNumber);
    expect(new Set(numbers).size).toBe(13);
    expect(numbers.filter((number) => number === 'ACC-000005')).toHaveLength(1);
    expect(numbers.filter((number) => number === 'ACC-000001')).toHaveLength(1);
    expect(rows.reduce((sum, row) => sum + row.total, 0)).toBe(16900);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('13');

    // The 15,700 row survives a fresh module load and another migration pass.
    const rawBefore = localStorage.getItem(STORAGE_KEYS.SALES);
    vi.resetModules();
    const { getAllSales: getAllSalesFresh } = await import('@/repositories/saleRepository');
    const { runStorageMigrations: runStorageMigrationsFresh } = await import('@/lib/storageMigration');
    runStorageMigrationsFresh();
    expect(localStorage.getItem(STORAGE_KEYS.SALES)).toBe(rawBefore);
    const freshRows = getAllSalesFresh();
    expect(freshRows).toHaveLength(13);
    expect(freshRows.find((row) => row.id === 'f07-hist-12')?.total).toBe(15700);
    expect(freshRows.find((row) => row.id === 'f07-hist-12')?.invoiceNumber).toBe('ACC-000012');
    expect(new Set(freshRows.map((row) => row.invoiceNumber)).size).toBe(13);
  });
});
