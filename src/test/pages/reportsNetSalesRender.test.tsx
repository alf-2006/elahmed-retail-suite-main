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

  it('renders the known amount with cents in the default month period', async () => {
    render(<ReportsPage />);

    await waitFor(() => expect(screen.getAllByText(`${fmt(709813.4)} ج.م`)).toHaveLength(2));
    expect(screen.queryByText(`${fmt(709813)} ج.م`)).not.toBeInTheDocument();
  });
});
