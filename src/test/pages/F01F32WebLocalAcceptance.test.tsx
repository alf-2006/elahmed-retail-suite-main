import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InvoicesTab from '@/components/settings/tabs/InvoicesTab';
import CustomerSelector from '@/components/pos/CustomerSelector';
import { STORAGE_KEYS } from '@/config';
import { normalizeSettings } from '@/contexts/SettingsContext';
import { addCustomer } from '@/data/customersData';
import { prepareSalesForExport } from '@/services/excelService';
import type { Sale } from '@/domain/types';

const toast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

describe('remaining Web/local acceptance — F-01 and F-32', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => cleanup());

  it('F-01 renders invoice-setting explanations and saves/reads legacy-shaped shop data', () => {
    localStorage.setItem(STORAGE_KEYS.INVOICE_SETTINGS, JSON.stringify({
      sales: { prefix: 'OLD-', padding: 4 },
      footerMessage: 'رسالة قديمة',
    }));

    render(<InvoicesTab />);

    expect(screen.getByText('إعدادات أرقام الفواتير')).toBeInTheDocument();
    expect(screen.getByText('تخصيص Prefix وPadding لكل نوع فاتورة')).toBeInTheDocument();
    expect(screen.getByText('إعدادات قالب الفاتورة')).toBeInTheDocument();
    expect(screen.getByText('نص يظهر أسفل كل فاتورة مطبوعة')).toBeInTheDocument();
    expect(screen.getAllByDisplayValue('OLD-')).toHaveLength(1);
    expect(screen.getByDisplayValue('رسالة قديمة')).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('OLD-'), { target: { value: 'NEW-' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'حفظ' })[0]);

    const savedInvoiceSettings = JSON.parse(localStorage.getItem(STORAGE_KEYS.INVOICE_SETTINGS)!);
    expect(savedInvoiceSettings.sales).toMatchObject({ prefix: 'NEW-', padding: 4 });
    expect(savedInvoiceSettings.footerMessage).toBe('رسالة قديمة');

    const migratedShop = normalizeSettings({
      shopName: 'متجر قديم F01',
      legalSuffix: 'ش. ذ. م. م',
      branchName: 'فرع قديم',
    } as never);
    expect(migratedShop.companyName).toBe('متجر قديم F01');
    expect(migratedShop.companySuffix).toBe('ش. ذ. م. م');
    expect(migratedShop.branchName).toBe('فرع قديم');
    console.log('F01 REAL UI: invoice explanations visible; legacy invoice settings saved/read; legacy shop aliases migrated');
  });

  it('F-32 searches a real customer by name, returns its ID, and preserves it in sales-report data', () => {
    const customer = addCustomer({ name: 'عميل F32 حقيقي', phone: '0100000032' });
    const selected = { id: '__cash__', name: 'عميل نقدي' };
    const onChange = vi.fn();

    render(<CustomerSelector selected={selected} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /عميل نقدي/ }));
    fireEvent.change(screen.getByPlaceholderText('بحث بالاسم أو الهاتف...'), { target: { value: 'F32 حقيقي' } });
    fireEvent.click(screen.getByRole('button', { name: /عميل F32 حقيقي/ }));

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      id: customer.id,
      name: 'عميل F32 حقيقي',
      phone: '0100000032',
    }));

    const sale: Sale = {
      id: 'f32-sale',
      invoiceNumber: 'F32-000001',
      date: '2026-12-06T10:00:00.000Z',
      items: [{ productId: 'f32-product', name: 'منتج F32', qty: 1, price: 320, cost: 200, lineDiscount: 0 }],
      subtotal: 320,
      discount: 0,
      total: 320,
      totalCost: 200,
      grossProfit: 120,
      marginPct: 37.5,
      paymentMethod: 'credit',
      customerId: customer.id,
      customerName: customer.name,
      employee: 'كاشير F32',
      status: 'active',
      voidedAt: null,
      voidReason: null,
      voidedBy: null,
    };
    const reportRow = prepareSalesForExport([sale])[0] as Record<string, unknown>;
    expect(reportRow.customerName).toBe('عميل F32 حقيقي');
    expect(reportRow.customerId).toBe(customer.id);
    expect(reportRow.total).toBe(320);
    console.log('F32 REAL UI: name search selected real customer ID; exported sales report retained customer name/ID and amount');
  });
});
