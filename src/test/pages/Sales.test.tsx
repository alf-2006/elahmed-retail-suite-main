import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Sale } from '@/domain/types';
import Sales from '@/pages/Sales';

const sale: Sale = {
  id: 'sale-f11',
  invoiceNumber: 'ACC-000011',
  date: '2026-12-02T08:00:00.000Z',
  items: [{
    productId: 'product-f11',
    name: 'هاتف اختبار',
    qty: 1,
    price: 100,
    cost: 70,
    lineDiscount: 0,
  }],
  subtotal: 100,
  discount: 0,
  total: 100,
  totalCost: 70,
  grossProfit: 30,
  marginPct: 30,
  paymentMethod: 'cash',
  employee: 'كاشير الاختبار',
  status: 'active',
  voidedAt: null,
  voidReason: null,
  voidedBy: null,
};

vi.mock('@/contexts/LanguageContext', () => ({
  useLanguage: () => ({
    t: (key: string) => ({
      'sales.title': 'سجل المبيعات',
      'sales.invoice': 'رقم الفاتورة',
      'sales.date': 'التاريخ',
      'sales.items': 'العناصر',
      'sales.amount': 'المبلغ',
      'sales.employee': 'الموظف',
    }[key] ?? key),
  }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'owner-f11' },
    isOwner: () => true,
  }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock('@/repositories/saleRepository', () => ({
  getAllSales: () => [sale],
  saveSale: vi.fn(),
}));

vi.mock('@/repositories/auditRepository', () => ({
  saveAuditEntries: vi.fn(),
}));

vi.mock('@/repositories/productRepository', () => ({
  getAllInventoryProducts: () => [],
  updateProductQuantity: vi.fn(),
}));

vi.mock('@/repositories/stockRepository', () => ({
  saveMovements: vi.fn(),
}));

vi.mock('@/services/saleService', () => ({
  markInvoiceReturned: vi.fn(),
  voidSale: vi.fn(),
}));

vi.mock('@/services/invoicePrinter', () => ({
  printInvoice: vi.fn(),
}));

vi.mock('@/data/walletsData', () => ({
  reverseSalePayment: vi.fn(),
}));

vi.mock('@/data/returnsData', () => ({
  getReturnedQuantitiesBySaleId: () => ({}),
}));

vi.mock('@/services/quickReturnService', () => ({
  registerQuickReturn: vi.fn(),
}));

vi.mock('@/services/excelService', () => ({
  exportToExcel: vi.fn(),
  SALES_COLUMNS: [],
  prepareSalesForExport: vi.fn(() => []),
}));

describe('Sales action buttons accessibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exposes unique Arabic names, titles, and keyboard-focusable targets for every invoice action', () => {
    render(<Sales />);

    const actions = [
      { name: 'طباعة الفاتورة', title: 'طباعة الفاتورة' },
      { name: 'إرجاع سريع', title: 'إرجاع سريع' },
      { name: 'فتح في صفحة المرتجعات', title: 'فتح في صفحة المرتجعات' },
      { name: 'إلغاء الفاتورة', title: 'إلغاء الفاتورة' },
    ];

    const buttons = actions.map(({ name, title }) => {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveAttribute('aria-label', name);
      expect(button).toHaveAttribute('title', title);
      expect(button).toHaveAttribute('type', 'button');
      expect(button).not.toHaveAttribute('tabindex', '-1');
      expect(button).toHaveProperty('tabIndex', 0);
      expect(button).toHaveClass('min-h-10', 'min-w-10', 'focus-visible:ring-2');
      return button;
    });

    expect(new Set(buttons.map((button) => button.getAttribute('aria-label'))).size).toBe(actions.length);
  });
});
