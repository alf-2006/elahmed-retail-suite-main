import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAllSales: vi.fn(),
  getReturnRecords: vi.fn(),
}));

vi.mock('@/repositories/saleRepository', () => ({ getAllSales: mocks.getAllSales }));
vi.mock('@/data/returnsData', () => ({ getReturnRecords: mocks.getReturnRecords }));

import ReportsPage from '@/pages/ReportsPage';
import { fmt } from '@/lib/format';

describe('ReportsPage net-sales card', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() { }
      unobserve() { }
      disconnect() { }
    });
    localStorage.clear();
    mocks.getReturnRecords.mockReturnValue([]);
    mocks.getAllSales.mockReturnValue([{
      id: 'sale-known',
      invoiceNumber: 'ACC-009999',
      date: new Date().toISOString(),
      total: 709813.4,
      grossProfit: 100000,
      items: [{ productId: 'p1', name: 'Known item', qty: 1, price: 709813.4, cost: 609813.4 }],
      paymentMethod: 'cash',
      status: 'active',
      voidedAt: null,
    }]);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows a million-plus net amount in full after refunds, including piastres', async () => {
    const today = new Date().toISOString();
    mocks.getAllSales.mockReturnValue([{ id: 'large', invoiceNumber: 'S-100', date: today,
      total: 1_000_010.64, grossProfit: 0, items: [], status: 'active', voidedAt: null }]);
    mocks.getReturnRecords.mockReturnValue([{ id: 'refund', originalSaleId: 'large', date: today,
      totalRefund: 10.39, items: [] }]);
    render(<ReportsPage />);
    const card = screen.getByText('صافي المبيعات', { exact: true }).closest('div.rounded-2xl');
    expect(card).toHaveTextContent('١٬٠٠٠٬٠٠٠٫٢٥ ج.م');
  });

  it('renders the known amount with cents in the default month period', async () => {
    render(<ReportsPage />);

    await waitFor(() => expect(screen.getAllByText(`${fmt(709813.4)} ج.م`)).toHaveLength(2));
    expect(screen.queryByText(`${fmt(709813)} ج.م`)).not.toBeInTheDocument();
  });

  it('shows gross sales, only in-period partial refunds, and the resulting net sales on the real report card', async () => {
    const inPeriod = new Date().toISOString();
    const outsidePeriod = '2025-01-15T12:00:00.000Z';
    mocks.getAllSales.mockReturnValue([{
      id: 'period-sale', invoiceNumber: 'S-F20', date: inPeriod, total: 15800,
      grossProfit: 5800, items: [{ productId: 'p1', name: 'Item', qty: 2, price: 7900, cost: 5000 }],
      paymentMethod: 'cash', status: 'active', voidedAt: null,
    }]);
    mocks.getReturnRecords.mockReturnValue([
      { id: 'partial-in-period', originalSaleId: 'period-sale', date: inPeriod, totalRefund: 150, items: [{ productId: 'p1', qty: 1, price: 150 }] },
      { id: 'outside-period', originalSaleId: 'period-sale', date: outsidePeriod, totalRefund: 999, items: [{ productId: 'p1', qty: 1, price: 999 }] },
    ]);

    render(<ReportsPage />);

    const card = screen.getByText('صافي المبيعات', { exact: true }).closest('div.rounded-2xl');
    expect(card).toHaveTextContent(`${fmt(15800)}`);
    expect(card).toHaveTextContent(`مرتجعات ${fmt(150)}`);
    expect(card).toHaveTextContent(`${fmt(15650)} ج.م`);
    expect(card).not.toHaveTextContent('999');
    await waitFor(() => expect(card).toHaveTextContent('مرتجعات ١٥٠'));
  });
});
