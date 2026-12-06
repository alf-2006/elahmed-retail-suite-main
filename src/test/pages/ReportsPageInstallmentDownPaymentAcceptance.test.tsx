import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ReportsPage from '@/pages/ReportsPage';

const mocks = vi.hoisted(() => ({
  getAllSales: vi.fn(),
  getMobiles: vi.fn(),
  getAllInventoryProducts: vi.fn(),
  getReturnRecords: vi.fn(),
  getDevices: vi.fn(),
  getComputers: vi.fn(),
  getMaintenanceOrders: vi.fn(),
  getContracts: vi.fn(),
  getExpenses: vi.fn(),
  getCars: vi.fn(),
  getDamagedItems: vi.fn(),
  getOtherRevenues: vi.fn(),
  isRepairRevenueEntry: vi.fn(),
  getSuppliers: vi.fn(),
  getSupplierTransactions: vi.fn(),
  getTotalOwedToSuppliers: vi.fn(),
  getWallets: vi.fn(),
  getWalletTransactions: vi.fn(),
  getTotalBalance: vi.fn(),
  getEmployees: vi.fn(),
}));

vi.mock('@/repositories/saleRepository', () => ({ getAllSales: mocks.getAllSales }));
vi.mock('@/data/mobilesData', () => ({ getMobiles: mocks.getMobiles }));
vi.mock('@/repositories/productRepository', () => ({ getAllInventoryProducts: mocks.getAllInventoryProducts }));
vi.mock('@/data/returnsData', () => ({ getReturnRecords: mocks.getReturnRecords }));
vi.mock('@/data/devicesData', () => ({ getDevices: mocks.getDevices }));
vi.mock('@/data/computersData', () => ({ getComputers: mocks.getComputers }));
vi.mock('@/data/maintenanceData', () => ({ getMaintenanceOrders: mocks.getMaintenanceOrders }));
vi.mock('@/data/repairsData', () => ({ getRepairStatusBucket: vi.fn(() => 'pending') }));
vi.mock('@/data/installmentsData', () => ({ getContracts: mocks.getContracts }));
vi.mock('@/data/expensesData', () => ({ getExpenses: mocks.getExpenses }));
vi.mock('@/data/carsData', () => ({ getCars: mocks.getCars }));
vi.mock('@/data/damagedData', () => ({ getDamagedItems: mocks.getDamagedItems }));
vi.mock('@/data/otherRevenueData', () => ({
  getOtherRevenues: mocks.getOtherRevenues,
  isRepairRevenueEntry: mocks.isRepairRevenueEntry,
}));
vi.mock('@/data/suppliersData', () => ({
  getSuppliers: mocks.getSuppliers,
  getSupplierTransactions: mocks.getSupplierTransactions,
  getTotalOwedToSuppliers: mocks.getTotalOwedToSuppliers,
}));
vi.mock('@/data/walletsData', () => ({
  getWallets: mocks.getWallets,
  getTransactions: mocks.getWalletTransactions,
  getTotalBalance: mocks.getTotalBalance,
}));
vi.mock('@/data/employeesData', () => ({ getEmployees: mocks.getEmployees }));

vi.stubGlobal('ResizeObserver', class {
  observe() { }
  unobserve() { }
  disconnect() { }
});

describe('F-13 reports installment down payment acceptance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    const createdAt = new Date().toISOString();
    mocks.getAllSales.mockReturnValue([]);
    mocks.getMobiles.mockReturnValue([]);
    mocks.getAllInventoryProducts.mockReturnValue([]);
    mocks.getReturnRecords.mockReturnValue([]);
    mocks.getDevices.mockReturnValue([]);
    mocks.getComputers.mockReturnValue([]);
    mocks.getMaintenanceOrders.mockReturnValue([]);
    mocks.getContracts.mockReturnValue([{
      id: 'f13-contract',
      contractNumber: 'INS-F13',
      createdAt,
      updatedAt: createdAt,
      customerName: 'عميل F13',
      productName: 'منتج تقسيط F13',
      cashPrice: 10000,
      installmentPrice: 12000,
      downPayment: 2000,
      paidTotal: 3000,
      remaining: 9000,
      status: 'active',
      payments: [],
      schedule: [],
    }, {
      id: 'f13-outside-period',
      contractNumber: 'INS-OLD',
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z',
      customerName: 'عقد خارج الفترة',
      productName: 'منتج قديم',
      cashPrice: 5000,
      installmentPrice: 6000,
      downPayment: 4000,
      paidTotal: 4000,
      remaining: 0,
      status: 'completed',
      payments: [],
      schedule: [],
    }]);
    mocks.getExpenses.mockReturnValue([]);
    mocks.getCars.mockReturnValue([]);
    mocks.getDamagedItems.mockReturnValue([]);
    mocks.getOtherRevenues.mockReturnValue([]);
    mocks.isRepairRevenueEntry.mockReturnValue(false);
    mocks.getSuppliers.mockReturnValue([]);
    mocks.getSupplierTransactions.mockReturnValue([]);
    mocks.getTotalOwedToSuppliers.mockReturnValue(0);
    mocks.getWallets.mockResolvedValue([]);
    mocks.getWalletTransactions.mockResolvedValue([]);
    mocks.getTotalBalance.mockResolvedValue(0);
    mocks.getEmployees.mockReturnValue([]);
  });

  it('shows the contract down payment as a distinct report KPI', async () => {
    render(<ReportsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'التقسيط' }));

    await waitFor(() => {
      const card = screen.getByText('إجمالي المقدم').closest('.rounded-2xl');
      expect(card).toBeTruthy();
      expect(card).toHaveTextContent('٢٬٠٠٠ ج.م');
      expect(card).toHaveTextContent('مقبوض عند إنشاء العقد');
      expect(screen.getByText('إجمالي التقسيط').closest('.rounded-2xl')).toHaveTextContent('١٢٬٠٠٠ ج.م');
      expect(screen.getByText('المحصّل').closest('.rounded-2xl')).toHaveTextContent('٣٬٠٠٠ ج.م');
      expect(screen.getByText('المتبقي').closest('.rounded-2xl')).toHaveTextContent('٩٬٠٠٠ ج.م');
      expect(card).not.toHaveTextContent('٦٬٠٠٠ ج.م');
    });
  });
});
