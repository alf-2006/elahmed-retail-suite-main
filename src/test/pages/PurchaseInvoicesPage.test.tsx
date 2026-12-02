import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PurchaseInvoicesPage from '@/pages/PurchaseInvoicesPage';

const { addPurchaseInvoice } = vi.hoisted(() => ({
  addPurchaseInvoice: vi.fn(),
}));

vi.mock('@/data/purchaseInvoicesData', () => ({
  getPurchaseInvoices: () => [],
  addPurchaseInvoice,
  applyPayment: vi.fn(),
  deletePurchaseInvoice: vi.fn(),
  getTotalUnpaid: () => 0,
  consumePurchaseWalletWarnings: () => [],
}));

vi.mock('@/data/suppliersData', () => ({
  getSuppliers: () => [{ id: 'supplier-1', name: 'مورد اختبار' }],
  getTotalOwedToSuppliers: () => 65_600,
}));

vi.mock('@/repositories/productRepository', () => ({
  getAllInventoryProducts: () => [],
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { fullName: 'مختبر' } }),
}));

vi.mock('@/components/confirm/confirmContext', () => ({
  useConfirm: () => ({ confirm: vi.fn() }),
}));

describe('PurchaseInvoicesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('labels invoice remainder separately from the supplier ledger balance', () => {
    render(<PurchaseInvoicesPage />);

    const invoiceRemainder = screen.getByText(/المتبقي على فواتير الشراء:/);
    const supplierLedger = screen.getByText(/رصيد دفتر الموردين \(يشمل الأرصدة الافتتاحية\):/);

    expect(invoiceRemainder).toHaveTextContent(`المتبقي على فواتير الشراء: ${Number(0).toLocaleString('ar-EG')} ج.م`);
    expect(supplierLedger).toHaveTextContent(`رصيد دفتر الموردين (يشمل الأرصدة الافتتاحية): ${Number(65_600).toLocaleString('ar-EG')} ج.م`);
    expect(screen.queryByText(/مستحقات:/)).not.toBeInTheDocument();
  });

  it('does not save a free-text line until its non-stock impact is explicitly confirmed', () => {
    render(<PurchaseInvoicesPage />);
    fireEvent.click(screen.getByRole('button', { name: /فاتورة جديدة/ }));
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: 'supplier-1' } });
    fireEvent.click(screen.getByRole('button', { name: /التالي/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'اسم المنتج في البند 1' }), {
      target: { value: 'خدمة تركيب' },
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'السعر في البند 1' }), {
      target: { value: '250' },
    });
    expect(screen.getByText('بند حر / خدمة أو مصروف — لا يزيد المخزون')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /التالي/ }));
    fireEvent.click(screen.getByRole('button', { name: /^حفظ$/ }));
    expect(addPurchaseInvoice).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'مراجعة أثر المخزون قبل الحفظ' })).toBeInTheDocument();
    expect(screen.getByText(/كل البنود تدخل إجمالي الفاتورة ودين المورد/)).toBeInTheDocument();
    expect(screen.getByText('بند حر / خدمة أو مصروف — لا يزيد المخزون')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /تأكيد وحفظ الفاتورة/ }));
    expect(addPurchaseInvoice).toHaveBeenCalledTimes(1);
    expect(addPurchaseInvoice.mock.calls[0][0].items[0]).toMatchObject({
      productName: 'خدمة تركيب',
      quantity: 1,
      unitPrice: 250,
    });
    expect(addPurchaseInvoice.mock.calls[0][0].items[0].productId).toBeUndefined();
  }, 15000);
});
