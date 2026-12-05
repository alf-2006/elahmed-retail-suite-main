import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import type { Sale } from '@/domain/types';

function makeSale(id: string, invoiceNumber: string, total = 1000): Sale {
  return {
    id,
    invoiceNumber,
    date: `2026-12-05T20:00:${id.slice(-2)}.000Z`,
    items: [{ productId: `product-${id}`, name: `منتج ${id}`, qty: 1, price: total, cost: 600, lineDiscount: 0 }],
    subtotal: total,
    discount: 0,
    total,
    totalCost: 600,
    grossProfit: 400,
    marginPct: 40,
    paymentMethod: 'cash',
    employee: 'cashier-f07',
    status: 'active',
    voidedAt: null,
    voidReason: null,
    voidedBy: null,
  };
}

describe('F-07 invoice identity and drawer acceptance', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
    Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
  });

  it('keeps seven generated invoices, drawer movements, and totals across a fresh reload', async () => {
    const { generateInvoiceNumber } = await import('@/services/saleService');
    const { saveSale } = await import('@/repositories/saleRepository');
    const { getWallets, recordSalePayment } = await import('@/data/walletsData');

    const generated: Sale[] = [];
    for (let index = 1; index <= 7; index += 1) {
      const sale = makeSale(`f07-sale-${String(index).padStart(2, '0')}`, generateInvoiceNumber());
      generated.push(sale);
      saveSale(sale);
      await recordSalePayment(sale);
    }

    const invoiceNumbers = generated.map((sale) => sale.invoiceNumber);
    expect(new Set(invoiceNumbers).size).toBe(7);
    expect(invoiceNumbers).toEqual([
      'ACC-000001', 'ACC-000002', 'ACC-000003', 'ACC-000004',
      'ACC-000005', 'ACC-000006', 'ACC-000007',
    ]);
    expect((await getWallets()).find((wallet) => wallet.isDefault)?.balance).toBe(7000);

    // Simulate reload: discard repository/data-module caches while keeping durable storage.
    vi.resetModules();
    const { getAllSales } = await import('@/repositories/saleRepository');
    const { getWallets: getWalletsAfterReload, getTransactions } = await import('@/data/walletsData');
    const reloadedSales = getAllSales();
    const reloadedDrawer = (await getWalletsAfterReload()).find((wallet) => wallet.isDefault);
    const transactions = await getTransactions(reloadedDrawer?.id);

    expect(reloadedSales).toHaveLength(7);
    expect(new Set(reloadedSales.map((sale) => sale.invoiceNumber)).size).toBe(7);
    expect(reloadedSales.reduce((sum, sale) => sum + sale.total, 0)).toBe(7000);
    expect(reloadedDrawer?.balance).toBe(7000);
    expect(transactions.filter((transaction) => transaction.subType === 'sale_cash')).toHaveLength(7);
    expect(transactions.reduce((sum, transaction) => sum + (transaction.type === 'deposit' ? transaction.amount : -transaction.amount), 0)).toBe(7000);

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES) || '[]')).toHaveLength(7);
  });
});
