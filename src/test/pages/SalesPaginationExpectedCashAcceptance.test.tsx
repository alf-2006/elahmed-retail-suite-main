import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Sale } from '@/domain/types';
import Sales from '@/pages/Sales';
import { buildShiftSummary } from '@/data/shiftData';

const { fixtureSales, getAllSalesMock } = vi.hoisted(() => {
  const sales: Sale[] = Array.from({ length: 41 }, (_, index) => {
    const sequence = index + 1;
    return {
      id: `f12-sale-${sequence}`,
      invoiceNumber: `F12-${String(sequence).padStart(3, '0')}`,
      date: `2026-12-06T${String(8 + Math.floor(index / 60)).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}:00.000Z`,
      items: [{
        productId: `f12-product-${sequence}`,
        name: `صنف F12 ${sequence}`,
        qty: 1,
        price: 100,
        cost: 60,
        lineDiscount: 0,
      }],
      subtotal: 100,
      discount: 0,
      total: 100,
      totalCost: 60,
      grossProfit: 40,
      marginPct: 40,
      paymentMethod: 'cash',
      employee: 'كاشير F12',
      status: 'active',
      voidedAt: null,
      voidReason: null,
      voidedBy: null,
    };
  });
  return { fixtureSales: sales, getAllSalesMock: vi.fn(() => sales) };
});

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
  useAuth: () => ({ user: { id: 'owner-f12' }, isOwner: () => false }),
}));

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/repositories/saleRepository', () => ({
  getAllSales: getAllSalesMock,
  saveSale: vi.fn(),
}));
vi.mock('@/repositories/auditRepository', () => ({ saveAuditEntries: vi.fn() }));
vi.mock('@/repositories/productRepository', () => ({
  getAllInventoryProducts: () => [],
  updateProductQuantity: vi.fn(),
}));
vi.mock('@/repositories/stockRepository', () => ({ saveMovements: vi.fn() }));
vi.mock('@/services/saleService', () => ({
  markInvoiceReturned: vi.fn(),
  voidSale: vi.fn(),
}));
vi.mock('@/services/invoicePrinter', () => ({ printInvoice: vi.fn() }));
vi.mock('@/data/walletsData', () => ({ reverseSalePayment: vi.fn() }));
vi.mock('@/data/customerDebtData', () => ({ voidCustomerDebtBySaleId: vi.fn() }));
vi.mock('@/data/returnsData', () => ({ getReturnedQuantitiesBySaleId: () => ({}) }));
vi.mock('@/services/quickReturnService', () => ({ registerQuickReturn: vi.fn() }));
vi.mock('@/services/excelService', () => ({
  exportToExcel: vi.fn(),
  SALES_COLUMNS: [],
  prepareSalesForExport: vi.fn(() => []),
}));

describe('F-12 Sales real-page pagination acceptance', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T12:00:00.000Z'));
    getAllSalesMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows all 41 sales across real ledger pages and preserves the expectedCash basis', () => {
    render(<Sales />);

    expect(screen.getByText('صفحة 1 من 3')).toBeTruthy();
    expect(screen.getByText('F12-041')).toBeTruthy();
    expect(screen.queryByText('F12-021')).toBeNull();
    expect(screen.getAllByRole('row')).toHaveLength(21); // header + 20 real sale rows

    const expectedCash = buildShiftSummary('tester', 0).expectedCash;
    expect(expectedCash).toBe(41 * 100);

    const outsideShiftSale = { ...fixtureSales[0], id: 'f12-outside-shift', invoiceNumber: 'F12-OUTSIDE', date: '2026-12-05T23:59:00.000Z' };
    getAllSalesMock.mockReturnValueOnce([...fixtureSales, outsideShiftSale]);
    expect(buildShiftSummary('tester', 0).expectedCash).toBe(41 * 100);

    const pageTotal = () => screen.getAllByRole('row').slice(1).reduce((total, row) => {
      const amount = within(row).getByText('100.00 ج.م');
      return total + Number(amount.textContent?.match(/[0-9]+(?:\.[0-9]+)?/)?.[0] ?? 0);
    }, 0);

    expect(pageTotal()).toBe(2000);

    fireEvent.click(screen.getByRole('button', { name: 'التالي' }));
    expect(screen.getByText('صفحة 2 من 3')).toBeTruthy();
    expect(screen.getByText('F12-021')).toBeTruthy();
    expect(screen.queryByText('F12-041')).toBeNull();
    expect(pageTotal()).toBe(2000);

    fireEvent.click(screen.getByRole('button', { name: 'التالي' }));
    expect(screen.getByText('صفحة 3 من 3')).toBeTruthy();
    expect(screen.getByText('F12-001')).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(2); // header + final sale row
    expect(pageTotal()).toBe(100);

    expect(2000 + 2000 + 100).toBe(expectedCash);
  });
});
