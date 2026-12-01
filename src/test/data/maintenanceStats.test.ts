import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
  Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
});

const ticket = (overrides: Record<string, unknown> = {}) => ({
  id: 't1',
  ticket_no: 'TKT-1',
  customer_name: 'أحمد صابر',
  customer_phone: '01000000000',
  device_category: 'mobile',
  device_model: 'iPhone 13',
  issue_description: 'شاشة مكسورة',
  status: 'received',
  package_price: 1500,
  partsCost: 800,
  final_cost: 0,
  createdAt: '2026-11-28T15:48:14.559Z',
  updatedAt: '2026-11-28T15:48:14.559Z',
  ...overrides,
});

describe('getMaintenanceOrders (repair tickets as source of truth)', () => {
  it('exposes maintenance page tickets so dashboard KPIs are not always zero', async () => {
    localStorage.setItem(STORAGE_KEYS.REPAIRS, JSON.stringify([ticket()]));
    const { getMaintenanceOrders } = await import('@/data/maintenanceData');
    const orders = getMaintenanceOrders();
    expect(orders).toHaveLength(1);
    expect(orders[0].orderNumber).toBe('TKT-1');
    expect(orders[0].status).toBe('pending');
    // تذكرة مفتوحة: لا إيراد ولا ربح بعد، لكنها تُعد ضمن الطلبات
    expect(orders[0].totalSale).toBe(0);
    expect(orders[0].netProfit).toBe(0);
  });

  it('uses final_cost as revenue once the ticket is finished', async () => {
    localStorage.setItem(STORAGE_KEYS.REPAIRS, JSON.stringify([ticket({ status: 'delivered', final_cost: 1800 })]));
    const { getMaintenanceOrders } = await import('@/data/maintenanceData');
    const [order] = getMaintenanceOrders();
    expect(order.status).toBe('delivered');
    expect(order.totalSale).toBe(1800);
    expect(order.netProfit).toBe(1000);
  });

  it('skips cancelled tickets and keeps legacy orders without duplication', async () => {
    localStorage.setItem(STORAGE_KEYS.REPAIRS, JSON.stringify([
      ticket(),
      ticket({ id: 't2', ticket_no: 'TKT-2', status: 'cancelled' }),
    ]));
    localStorage.setItem(STORAGE_KEYS.MAINTENANCE, JSON.stringify([
      { id: 't1', orderNumber: 'OLD-DUP', netProfit: 0 },
      { id: 'legacy-1', orderNumber: 'MNT-0001', customerName: 'قديم', netProfit: 50 },
    ]));
    const { getMaintenanceOrders } = await import('@/data/maintenanceData');
    const orders = getMaintenanceOrders();
    expect(orders.map(o => o.id).sort()).toEqual(['legacy-1', 't1']);
  });
  it('drops cancelled legacy orders that no ticket references', async () => {
    localStorage.setItem(STORAGE_KEYS.MAINTENANCE, JSON.stringify([
      { id: 'legacy-cancel', orderNumber: 'MNT-0009', status: 'cancelled', totalSale: 900, netProfit: 900 },
      { id: 'legacy-open', orderNumber: 'MNT-0010', status: 'pending', totalSale: 0, netProfit: 0 },
    ]));
    const { getMaintenanceOrders } = await import('@/data/maintenanceData');
    expect(getMaintenanceOrders().map(o => o.id)).toEqual(['legacy-open']);
  });
});
