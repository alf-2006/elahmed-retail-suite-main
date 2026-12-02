import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from '@/config';
import { invalidateBatchesCache } from '@/data/batchesData';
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

class ResizeObserverStub {
  observe(): void { }
  unobserve(): void { }
  disconnect(): void { }
}

Object.defineProperty(globalThis, 'ResizeObserver', {
  configurable: true,
  writable: true,
  value: ResizeObserverStub,
});

const localDateKey = (): string => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

const amount = (value: number): string =>
  value.toLocaleString('ar-EG', { maximumFractionDigits: 0 });

const kpiCard = (label: string): HTMLElement => {
  const labelNode = screen.getByText(label);
  const card = labelNode.closest('.rounded-2xl');
  if (!card) throw new Error(`KPI card not found for ${label}`);
  return card as HTMLElement;
};

const kpiValue = (label: string): HTMLElement => {
  const value = kpiCard(label).querySelector('p.tabular-nums');
  if (!value) throw new Error(`KPI value not found for ${label}`);
  return value as HTMLElement;
};

const expectAmount = (label: string, value: number): void => {
  expect(kpiValue(label).textContent).toBe(`${amount(value)} ج.م`);
};

const inventoryProducts = [
  {
    id: 'fifo-phone',
    name: 'FIFO phone',
    costPrice: 999,
    sellingPrice: 1500,
    quantity: 3,
    source: 'mobile',
    deletedAt: null,
  },
  {
    id: 'zero-cost-accessory',
    name: 'Zero-cost accessory',
    costPrice: 0,
    sellingPrice: 100,
    quantity: 5,
    source: 'mobile_acc',
    deletedAt: null,
  },
  {
    id: 'ordinary-part',
    name: 'Ordinary part',
    costPrice: 50,
    sellingPrice: 75,
    quantity: 2,
    source: 'device_spare',
    deletedAt: null,
  },
];

describe('Reports overview inventory and damaged KPIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    invalidateBatchesCache();

    mocks.getAllSales.mockReturnValue([]);
    mocks.getMobiles.mockReturnValue([]);
    mocks.getAllInventoryProducts.mockReturnValue(inventoryProducts);
    mocks.getReturnRecords.mockReturnValue([]);
    mocks.getDevices.mockReturnValue([]);
    mocks.getComputers.mockReturnValue([]);
    mocks.getMaintenanceOrders.mockReturnValue([]);
    mocks.getContracts.mockReturnValue([]);
    mocks.getExpenses.mockReturnValue([]);
    mocks.getCars.mockReturnValue([]);
    mocks.getOtherRevenues.mockReturnValue([]);
    mocks.isRepairRevenueEntry.mockReturnValue(false);
    mocks.getSuppliers.mockReturnValue([]);
    mocks.getSupplierTransactions.mockReturnValue([]);
    mocks.getTotalOwedToSuppliers.mockReturnValue(0);
    mocks.getWallets.mockResolvedValue([]);
    mocks.getWalletTransactions.mockResolvedValue([]);
    mocks.getTotalBalance.mockResolvedValue(0);
    mocks.getEmployees.mockReturnValue([]);

    // The FIFO helper is intentionally not mocked: 2 units at 100 plus
    // 1 unit at 200 gives a weighted cost of 133.33 and a stock value of 400.
    localStorage.setItem(STORAGE_KEYS.BATCHES, JSON.stringify([
      {
        id: 'fifo-batch-1',
        productId: 'fifo-phone',
        costPrice: 100,
        quantity: 2,
        remainingQty: 2,
        purchaseDate: '2026-01-01T00:00:00.000Z',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'fifo-batch-2',
        productId: 'fifo-phone',
        costPrice: 200,
        quantity: 1,
        remainingQty: 1,
        purchaseDate: '2026-02-01T00:00:00.000Z',
        createdAt: '2026-02-01T00:00:00.000Z',
      },
    ]));
  });

  it('surfaces nonzero stock value and an explicit in-range 50,000 writeoff', async () => {
    mocks.getDamagedItems.mockReturnValue([{
      id: 'damaged-50k',
      date: localDateKey(),
      productName: 'Recorded damaged stock',
      quantity: 1,
      costPrice: 50_000,
      totalLoss: 50_000,
      reason: 'Explicitly recorded writeoff',
      category: 'other',
      addedBy: 'test fixture',
      createdAt: new Date().toISOString(),
    }]);

    render(<ReportsPage />);

    await waitFor(() => {
      expectAmount('قيمة المخزون', 500);
      expect(kpiCard('قيمة المخزون')).toHaveTextContent('3 صنف');
      expectAmount('خسائر الهالك', 50_000);
    });
  });

  it('surfaces zero damaged loss when no damaged record is present', async () => {
    mocks.getDamagedItems.mockReturnValue([]);

    render(<ReportsPage />);

    await waitFor(() => {
      expectAmount('قيمة المخزون', 500);
      expectAmount('خسائر الهالك', 0);
    });
  });

  it('rejects a phantom 50,000 when asserting an exact zero', async () => {
    mocks.getDamagedItems.mockReturnValue([{
      id: 'synthetic-phantom', date: localDateKey(), totalLoss: 50_000,
    }]);
    render(<ReportsPage />);
    await waitFor(() => expectAmount('خسائر الهالك', 50_000));
    // Demonstrate the original false-positive and the new assertion's rejection.
    expect(kpiCard('خسائر الهالك')).toHaveTextContent(amount(0));
    expect(() => expectAmount('خسائر الهالك', 0)).toThrow();
  });

  it('filters an older writeoff without removing it when the period changes', async () => {
    const older = new Date();
    older.setMonth(older.getMonth() - 2);
    const records = [{ id: 'retained-50k', date: older.toISOString(), totalLoss: 50_000 }];
    mocks.getDamagedItems.mockReturnValue(records);
    render(<ReportsPage />);
    await waitFor(() => expectAmount('خسائر الهالك', 0));
    fireEvent.click(screen.getByRole('button', { name: 'هذا العام' }));
    await waitFor(() => expectAmount('خسائر الهالك', 50_000));
    fireEvent.click(screen.getByRole('button', { name: 'اليوم' }));
    await waitFor(() => expectAmount('خسائر الهالك', 0));
    expect(records).toEqual([{ id: 'retained-50k', date: older.toISOString(), totalLoss: 50_000 }]);
  }, 20_000);

  it('preserves an available zero-cost batch instead of falling back to the old price', async () => {
    mocks.getDamagedItems.mockReturnValue([]);
    mocks.getAllInventoryProducts.mockReturnValue(inventoryProducts.map(p =>
      p.id === 'zero-cost-accessory' ? { ...p, costPrice: 888 } : p));
    const batches = JSON.parse(localStorage.getItem(STORAGE_KEYS.BATCHES) ?? '[]');
    localStorage.setItem(STORAGE_KEYS.BATCHES, JSON.stringify([...batches, {
      id: 'zero-batch', productId: 'zero-cost-accessory', costPrice: 0,
      quantity: 5, remainingQty: 5, purchaseDate: '2026-01-01', createdAt: '2026-01-01',
    }]));
    invalidateBatchesCache();
    render(<ReportsPage />);
    await waitFor(() => {
      expectAmount('قيمة المخزون', 500);
      expectAmount('خسائر الهالك', 0);
    });
  });
});
