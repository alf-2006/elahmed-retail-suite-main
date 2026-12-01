import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { toLocalDateKey } from '@/domain/dateKeys';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
  Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
});

const today = toLocalDateKey(new Date());
const oldDate = '2025-01-10T10:00:00.000Z';

const ticket = (overrides: Record<string, unknown> = {}) => ({
  id: `t-${Math.random()}`,
  ticket_no: 'TKT',
  customer_name: 'أحمد',
  customer_phone: '01000000000',
  device_category: 'mobile',
  device_model: 'iPhone',
  issue_description: 'شاشة',
  status: 'delivered',
  package_price: 1000,
  partsCost: 400,
  final_cost: 1000,
  createdAt: `${today}T09:00:00.000Z`,
  updatedAt: `${today}T09:00:00.000Z`,
  completedAt: `${today}T10:00:00.000Z`,
  ...overrides,
});

describe('maintenance today profit', () => {
  it('counts tickets completed today', async () => {
    localStorage.setItem(STORAGE_KEYS.REPAIRS, JSON.stringify([ticket()]));
    const { getTodayMaintenanceNetProfit, getTodayPartsCost } = await import('@/data/maintenanceData');
    expect(getTodayPartsCost()).toBe(400);
    expect(getTodayMaintenanceNetProfit()).toBe(600);
  });

  it('does not count an old ticket that was only edited today', async () => {
    localStorage.setItem(STORAGE_KEYS.REPAIRS, JSON.stringify([
      ticket({ createdAt: oldDate, completedAt: oldDate, updatedAt: new Date().toISOString() }),
    ]));
    const { getTodayMaintenanceNetProfit, getTodayPartsCost } = await import('@/data/maintenanceData');
    expect(getTodayPartsCost()).toBe(0);
    expect(getTodayMaintenanceNetProfit()).toBe(0);
  });

  it('ignores tickets that are still open', async () => {
    localStorage.setItem(STORAGE_KEYS.REPAIRS, JSON.stringify([ticket({ status: 'in_progress' })]));
    const { getTodayMaintenanceNetProfit } = await import('@/data/maintenanceData');
    expect(getTodayMaintenanceNetProfit()).toBe(0);
  });
});
