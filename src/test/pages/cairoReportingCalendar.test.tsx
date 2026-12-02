import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const mocks = vi.hoisted(() => ({ sales: vi.fn(), returns: vi.fn(), maintenance: vi.fn(), expenses: vi.fn(), resetDay: 0, resetDate: '' }));
vi.mock('@/repositories/saleRepository', () => ({ getAllSales: mocks.sales }));
vi.mock('@/data/returnsData', () => ({ getReturnRecords: mocks.returns }));
vi.mock('@/data/maintenanceData', () => ({ getMaintenanceOrders: mocks.maintenance }));
vi.mock('@/data/expensesData', () => ({ getExpenses: mocks.expenses }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ hasPermission: () => true }) }));
vi.mock('@/data/monthlyResetData', () => ({
  getMonthlyResetSettings: () => ({ resetDay: mocks.resetDay, lastResetDate: mocks.resetDate }),
  shouldAutoReset: () => false, archiveCurrentPeriod: vi.fn(), buildPeriodSnapshot: vi.fn(),
}));
vi.mock('@/components/dashboard/SalesCharts', () => ({
  WeeklyBarChart: ({ data }: { data: unknown }) => <pre data-testid="weekly">{JSON.stringify(data)}</pre>,
}));
vi.mock('recharts', () => {
  const Wrapper = ({ children }: { children?: ReactNode }) => <>{children}</>;
  const Chart = ({ data }: { data: unknown }) => <pre data-testid="report-chart">{JSON.stringify(data)}</pre>;
  return {
    BarChart: Chart, LineChart: Chart, AreaChart: Chart, PieChart: Wrapper,
    ResponsiveContainer: Wrapper, Bar: Wrapper, Line: Wrapper, Area: Wrapper, Pie: Wrapper,
    Cell: Wrapper, XAxis: Wrapper, YAxis: Wrapper, CartesianGrid: Wrapper,
    Tooltip: Wrapper, Legend: Wrapper,
  };
});

import Dashboard from '@/pages/Dashboard';
import ReportsPage from '@/pages/ReportsPage';
import { fmt } from '@/lib/format';

const makeSale = (id: string, date: string, total: number) => ({
  id, invoiceNumber: id, date, total, grossProfit: 10, totalCost: total - 10,
  items: [], status: 'active', voidedAt: null, paymentMethod: 'cash',
});

// No TZ setter: expectations are identical under UTC and Africa/Cairo.
describe.each([
  { season: 'winter', now: '2026-01-31T22:30:00Z', day: '2026-02-01', before: '2026-01-31T21:59:59Z', after: '2026-01-31T22:00:00Z', offset: '2026-02-01T00:15:00+02:00', month: 'فبراير' },
  { season: 'summer', now: '2026-04-30T21:30:00Z', day: '2026-05-01', before: '2026-04-30T20:59:59Z', after: '2026-04-30T21:00:00Z', offset: '2026-05-01T00:15:00+03:00', month: 'مايو' },
])('reporting pages Cairo $season calendar', fixture => {
  beforeEach(() => {
    localStorage.clear();
    mocks.resetDay = 0;
    mocks.resetDate = '';
    // Freeze only Date, leaving React's async timers operational.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(fixture.now));
    mocks.sales.mockReturnValue([
      makeSale('yesterday', fixture.before, 900), makeSale('zoned', fixture.after, 100),
      makeSale('offset', fixture.offset, 200), makeSale('plain', fixture.day, 300),
    ]);
    mocks.returns.mockReturnValue([{ id: 'refund', date: fixture.after, totalRefund: 25, items: [] }]);
    mocks.maintenance.mockReturnValue([{ id: 'maintenance', createdAt: fixture.after, totalSale: 80, netProfit: 40, status: 'done' }]);
    mocks.expenses.mockReturnValue([{ id: 'expense', date: fixture.after, amount: 50, category: 'rent' }]);
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

  it('Dashboard uses Cairo today/yesterday, weekly labels and both monthly filters', async () => {
    await act(async () => { render(<MemoryRouter><Dashboard /></MemoryRouter>); });
    const today = screen.getByText('صافي مبيعات اليوم').parentElement!.parentElement!;
    expect(today).toHaveTextContent(`${fmt(575)} ج.م`);
    const comparison = screen.getByText('مبيعات هذا الشهر').parentElement!;
    expect(comparison).toHaveTextContent(fmt(600));
    expect(comparison.parentElement!.parentElement).toHaveTextContent(`${fmt(900)} ج.م`);
    const weekly = JSON.parse(screen.getByTestId('weekly').textContent!);
    expect(weekly.at(-1)).toMatchObject({ rev: 600, count: 3 });
    expect(weekly.at(-2)).toMatchObject({ rev: 900, count: 1 });
    expect(weekly.at(-1).day).toBe(fixture.season === 'winter' ? 'الأحد' : 'الجمعة');
    // Six-month trend must include maintenance in the current Cairo month.
    expect(screen.getByText(fixture.month).parentElement).toHaveTextContent(`${fmt(680)} ج.م`);
  });

  it('Dashboard reset-period filter uses Cairo calendar for timestamps and plain dates', async () => {
    mocks.resetDay = 1;
    mocks.resetDate = fixture.day;
    await act(async () => { render(<MemoryRouter><Dashboard /></MemoryRouter>); });
    const revenue = screen.getByText('صافي المبيعات').parentElement!.parentElement!;
    expect(revenue).toHaveTextContent(`${fmt(575)} ج.م`);
    expect(revenue).toHaveTextContent('3 فاتورة');
  });

  it('Reports filters sales/returns/maintenance/expenses and groups chart rows in the same Cairo day/month', async () => {
    await act(async () => { render(<ReportsPage />); });
    const card = screen.getByText('صافي المبيعات').parentElement!;
    expect(card).toHaveTextContent(`${fmt(575)} ج.م`);
    expect(card).toHaveTextContent('3 فاتورة');
    expect(screen.getByText('إجمالي المصروفات').parentElement).toHaveTextContent(`${fmt(50)} ج.م`);
    const charts = screen.getAllByTestId('report-chart').map(el => JSON.parse(el.textContent!));
    expect(charts[0]).toHaveLength(1);
    expect(charts[0][0]).toMatchObject({ مبيعات: 575, صيانة: 80 });
    expect(charts[1].at(-1)).toMatchObject({ شهر: fixture.month, مبيعات: 575, صيانة: 80, مصروفات: 50 });
    fireEvent.click(screen.getByRole('button', { name: 'اليوم' }));
    expect(card).toHaveTextContent(`${fmt(575)} ج.م`);
    fireEvent.click(screen.getByRole('button', { name: 'المبيعات' }));
    expect(screen.getByText('فواتير اليوم').parentElement).toHaveTextContent('3');
  });
});
