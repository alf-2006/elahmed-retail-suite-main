import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Installments from '@/pages/Installments';
import { STORAGE_KEYS } from '@/config';
import { getCustomers } from '@/data/customersData';
import { getContracts } from '@/data/installmentsData';
import { buildInvoiceHtml } from '@/services/invoicePrinter';
import type { Sale } from '@/domain/types';

const toast = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'f22-owner', fullName: 'مالك F22', role: 'owner' } }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/services/excelService', async () => {
  const actual = await vi.importActual<typeof import('@/services/excelService')>('@/services/excelService');
  return actual;
});

describe('F-22 real installments UI acceptance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    delete window.electron;
  });

  afterEach(() => cleanup());

  it('creates a real installment contract linked to CRM and keeps it independent from sales', async () => {
    render(
      <MemoryRouter initialEntries={['/installments?type=transfer']}>
        <Installments />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByRole('textbox', { name: /مرجع المعاملة المستقلة/ }), { target: { value: 'F22-UI-0001' } });
    fireEvent.change(screen.getByPlaceholderText('الاسم الرباعي...'), { target: { value: 'عميل F22' } });
    fireEvent.change(screen.getAllByPlaceholderText('01X...')[0], { target: { value: '01000000022' } });
    const numbers = screen.getAllByRole('spinbutton');
    fireEvent.change(numbers[1], { target: { value: '12000' } });
    fireEvent.change(numbers[2], { target: { value: '2000' } });
    fireEvent.change(numbers[3], { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'إنشاء العقد' }));

    const contracts = getContracts();
    expect(contracts).toHaveLength(1);
    expect(contracts[0]).toMatchObject({
      customerName: 'عميل F22',
      customerId: expect.any(String),
      downPayment: 2000,
      installmentPrice: 12000,
    });
    expect(getCustomers()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: contracts[0].customerId, name: 'عميل F22' }),
    ]));
    expect(localStorage.getItem(STORAGE_KEYS.SALES)).toBeNull();
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: expect.stringContaining('تم إنشاء عقد') })));
  });

  it('prints the saved shop identity on an actual invoice template after settings persist', () => {
    localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify({
      companyName: 'شركة F22 الفعلية',
      companySuffix: 'ش. ذ. م. م',
      branchAddress: 'عنوان فرع F22',
      shopPhone: '01000000022',
    }));

    const sale: Sale = {
      id: 'f22-sale-1',
      invoiceNumber: 'ACC-000022',
      date: '2026-12-06T08:00:00.000Z',
      items: [{ productId: 'f22-product', name: 'منتج F22', qty: 1, price: 12000, cost: 9000, lineDiscount: 0 }],
      subtotal: 12000,
      discount: 0,
      total: 12000,
      totalCost: 9000,
      grossProfit: 3000,
      marginPct: 25,
      paymentMethod: 'cash',
      customerId: 'f22-customer',
      customerName: 'عميل F22',
      employee: 'cashier-f22',
      voidedAt: null,
      voidReason: null,
      voidedBy: null,
    };

    const html = buildInvoiceHtml(sale);
    expect(html).toContain('<div class="logo">شركة F22 الفعلية</div>');
    expect(html).toContain('<div class="shop-name-en">ش. ذ. م. م</div>');
    expect(html).toContain('عنوان فرع F22');
    expect(html).toContain('عميل F22');
  });
});
