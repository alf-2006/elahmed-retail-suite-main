import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PurchaseInvoicesPage from '@/pages/PurchaseInvoicesPage';

vi.mock('@/components/confirm/confirmContext', () => ({
  useConfirm: () => ({ confirm: vi.fn() }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock('@/repositories/productRepository', () => ({
  getAllInventoryProducts: () => [],
}));

vi.mock('@/data/purchaseInvoicesData', () => ({
  getPurchaseInvoices: () => [],
  getTotalUnpaid: () => 0,
  addPurchaseInvoice: vi.fn(),
  applyPayment: vi.fn(),
  deletePurchaseInvoice: vi.fn(),
  consumePurchaseWalletWarnings: () => [],
}));

vi.mock('@/data/suppliersData', () => ({
  getSuppliers: () => [],
  getTotalOwedToSuppliers: () => 65_600,
}));

describe('PurchaseInvoicesPage payable summaries', () => {
  it('labels invoice remainder separately from the supplier ledger balance', () => {
    render(<PurchaseInvoicesPage />);

    const invoiceRemainder = screen.getByText(/المتبقي على فواتير الشراء:/);
    const supplierLedger = screen.getByText(/رصيد دفتر الموردين \(يشمل الأرصدة الافتتاحية\):/);

    expect(invoiceRemainder).toHaveTextContent(`المتبقي على فواتير الشراء: ${Number(0).toLocaleString('ar-EG')} ج.م`);
    expect(supplierLedger).toHaveTextContent(`رصيد دفتر الموردين (يشمل الأرصدة الافتتاحية): ${Number(65_600).toLocaleString('ar-EG')} ج.م`);
    expect(screen.queryByText(/مستحقات:/)).not.toBeInTheDocument();
  });
});
