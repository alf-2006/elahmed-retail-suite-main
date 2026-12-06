import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAllSales: vi.fn(),
  getReturnRecords: vi.fn(),
}));

vi.mock('@/repositories/saleRepository', () => ({ getAllSales: mocks.getAllSales }));
vi.mock('@/data/returnsData', () => ({ getReturnRecords: mocks.getReturnRecords }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ hasPermission: () => true }),
}));
vi.mock('@/components/dashboard/DashboardWidgets', () => ({
  GlobalSearch: () => null,
  HeroKPI: ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
    <section aria-label={label}><strong>{value}</strong><span>{sub}</span></section>
  ),
  MetricPill: () => null,
  BarRow: () => null,
  SectionLabel: () => null,
}));
vi.mock('@/components/dashboard/SalesCharts', () => ({ WeeklyBarChart: () => null }));
vi.mock('react-router-dom', () => ({ Link: ({ children }: { children: React.ReactNode }) => <>{children}</>, useNavigate: () => vi.fn() }));

import Dashboard from '@/pages/Dashboard';
import { fmtMoney } from '@/lib/format';

describe('Dashboard net-sales surface', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('gx_monthly_reset_settings', JSON.stringify({ resetDay: 1, lastResetDate: new Date().toISOString().slice(0, 10) }));
    mocks.getAllSales.mockReturnValue([{
      id: 'period-sale', invoiceNumber: 'S-F20', date: new Date().toISOString(), total: 15800,
      grossProfit: 5800, items: [{ productId: 'p1', name: 'Item', qty: 2, price: 7900, cost: 5000 }],
      paymentMethod: 'cash', status: 'active', voidedAt: null,
    }]);
    mocks.getReturnRecords.mockReturnValue([
      { id: 'partial-in-period', originalSaleId: 'period-sale', date: new Date().toISOString(), totalRefund: 150, items: [{ productId: 'p1', qty: 1, price: 150 }] },
      { id: 'outside-period', originalSaleId: 'period-sale', date: '2025-01-15T12:00:00.000Z', totalRefund: 999, items: [{ productId: 'p1', qty: 1, price: 999 }] },
    ]);
  });

  it('shows the same gross, in-period refund, and net values as ReportsPage', () => {
    render(<Dashboard />);
    const card = screen.getByRole('region', { name: 'صافي المبيعات' });
    expect(card).toHaveTextContent(fmtMoney(15800));
    expect(card).toHaveTextContent(`مرتجعات ${fmtMoney(150)}`);
    expect(card).toHaveTextContent(fmtMoney(15650));
    expect(card).not.toHaveTextContent('999');
  });
});
