import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { createBackup, verifyBackupChecksum } from '@/lib/backupRestore';
import { restoreBackupData } from '@/data/backupData';

const customer = {
  id: 'f16-customer-1',
  name: 'عميل قبول F-16',
  phone: '01000000016',
  createdAt: '2026-12-05T18:00:00.000Z',
};

const sale = {
  id: 'f16-sale-1',
  invoiceNumber: 'F16-000001',
  customerId: customer.id,
  total: 1250,
  paymentMethod: 'credit',
  createdAt: '2026-12-05T18:01:00.000Z',
  items: [{ id: 'f16-item-1', name: 'صنف قبول', quantity: 1, salePrice: 1250 }],
};

const debt = {
  id: 'f16-debt-1',
  saleId: sale.id,
  invoiceNumber: sale.invoiceNumber,
  customerId: customer.id,
  customerName: customer.name,
  originalAmount: 1250,
  paidAmount: 250,
  remaining: 1000,
  status: 'open',
  payments: [{ id: 'f16-payment-1', amount: 250, date: '2026-12-05T18:02:00.000Z' }],
  createdAt: '2026-12-05T18:01:00.000Z',
  updatedAt: '2026-12-05T18:02:00.000Z',
};

describe('F-16 acceptance — backup, restore, then fresh-module read', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  it('restores customer, sale, debt and invoice settings after business-data loss', async () => {
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify([customer]));
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([sale]));
    localStorage.setItem(STORAGE_KEYS.CUSTOMER_DEBTS, JSON.stringify([debt]));
    localStorage.setItem(STORAGE_KEYS.INVOICE_SETTINGS, JSON.stringify({ companyName: 'شركة F-16', suffix: 'ش.ذ.م.م' }));
    localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify({ theme: 'light', language: 'ar' }));
    localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify({ id: 'session-owner' }));

    const backup = await createBackup({ note: 'F-16 acceptance backup' });
    expect(backup.inventory?.CUSTOMERS).toEqual([customer]);
    expect(backup.inventory?.CUSTOMER_DEBTS).toEqual([debt]);
    expect(backup.sales).toEqual([sale]);
    expect(await verifyBackupChecksum(backup)).toEqual({ ok: true });

    // Simulate accidental deletion/change before restore.
    localStorage.removeItem(STORAGE_KEYS.CUSTOMERS);
    localStorage.removeItem(STORAGE_KEYS.SALES);
    localStorage.setItem(STORAGE_KEYS.CUSTOMER_DEBTS, JSON.stringify([{ id: 'stale-debt' }]));
    localStorage.setItem(STORAGE_KEYS.INVOICE_SETTINGS, JSON.stringify({ companyName: 'بيانات تالفة' }));

    expect(restoreBackupData(JSON.stringify(backup))).toBe(true);

    // Simulate a Web restart: business readers are imported again after restore.
    vi.resetModules();
    const { getCustomers } = await import('@/data/customersData');
    const { getCustomerDebts } = await import('@/data/customerDebtData');
    const { getAllSales } = await import('@/repositories/saleRepository');

    expect(getCustomers()).toEqual([expect.objectContaining(customer)]);
    expect(getAllSales()).toEqual([expect.objectContaining({
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      customerId: sale.customerId,
      total: sale.total,
      paymentMethod: sale.paymentMethod,
    })]);
    expect(getCustomerDebts()).toEqual([expect.objectContaining({
      id: debt.id,
      saleId: debt.saleId,
      remaining: debt.remaining,
      status: debt.status,
    })]);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.INVOICE_SETTINGS)!)).toEqual({
      companyName: 'شركة F-16',
      suffix: 'ش.ذ.م.م',
    });
    // Active session and local app preferences are intentionally preserved.
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.AUTH_USER)!)).toEqual({ id: 'session-owner' });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.APP_SETTINGS)!)).toEqual({ theme: 'light', language: 'ar' });
  });
});
