import { act, render, waitFor } from '@testing-library/react';
import { describe, expect, it, beforeEach } from 'vitest';
import React from 'react';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { STORAGE_KEYS } from '@/config';
import { buildInvoiceHtml } from '@/services/invoicePrinter';
import type { Sale } from '@/domain/types';

const sale: Sale = {
  id: 'f01-sale-1',
  invoiceNumber: 'SAL-010001',
  date: '2026-12-05T20:00:00.000Z',
  items: [{ productId: 'f01-product-1', name: 'منتج قبول F-01', qty: 1, price: 150, cost: 100, lineDiscount: 0 }],
  subtotal: 150,
  discount: 0,
  total: 150,
  totalCost: 100,
  grossProfit: 50,
  marginPct: 33.33,
  paymentMethod: 'cash',
  employee: 'cashier-f01',
  voidedAt: null,
  voidReason: null,
  voidedBy: null,
};

function SaveCompanyIdentity(): null {
  const { updateSettings } = useSettings();
  const saved = React.useRef(false);
  React.useEffect(() => {
    if (saved.current) return;
    saved.current = true;
    updateSettings({
      companyName: 'شركة قبول F-01',
      companySuffix: 'ش. ذ. م. م',
      branchName: 'الفرع الرئيسي',
      branchAddress: 'عنوان اختبار F-01',
    });
  }, [updateSettings]);
  return null;
}

describe('F-01 actual invoice identity acceptance', () => {
  beforeEach(() => localStorage.clear());

  it('persists company identity through SettingsProvider and prints it on the invoice', async () => {
    render(
      <SettingsProvider>
        <SaveCompanyIdentity />
      </SettingsProvider>,
    );

    await waitFor(() => {
      const persisted = JSON.parse(localStorage.getItem(STORAGE_KEYS.APP_SETTINGS) || '{}');
      expect(persisted.companyName).toBe('شركة قبول F-01');
      expect(persisted.companySuffix).toBe('ش. ذ. م. م');
    });

    let invoiceHtml = '';
    await act(async () => {
      invoiceHtml = buildInvoiceHtml(sale);
    });

    expect(invoiceHtml).toContain('<div class="logo">شركة قبول F-01</div>');
    expect(invoiceHtml).toContain('<div class="shop-name-en">ش. ذ. م. م</div>');
    expect(invoiceHtml).toContain('عنوان اختبار F-01');
  });
});
