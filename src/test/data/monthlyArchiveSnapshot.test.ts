import { beforeEach, describe, expect, it } from 'vitest';
import { archiveCurrentPeriod, buildPeriodSnapshot, getMonthlyArchive, getMonthlyResetSettings } from '@/data/monthlyResetData';
import { STORAGE_KEYS } from '@/config';

function sale(id: string, date: string, total: number, profit: number, extra: Record<string, unknown> = {}) {
  return { id, invoiceNumber: id, date, items: [], subtotal: total, discount: 0, total, totalCost: total - profit, grossProfit: profit, marginPct: 0, paymentMethod: 'cash', employee: 'admin', voidedAt: null, ...extra };
}

describe('أرشيف التصفير الشهري يحتوي إحصائيات حقيقية', () => {
  beforeEach(() => localStorage.clear());

  it('يحسب المبيعات والأرباح والمصروفات للفترة', () => {
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([
      sale('a', '2026-11-10T10:00:00Z', 1000, 200),
      sale('b', '2026-11-20T10:00:00Z', 500, 100),
      sale('c', '2026-11-21T10:00:00Z', 700, 100, { voidedAt: '2026-11-21T11:00:00Z' }),
    ]));
    localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify([
      { id: 'e1', date: '2026-11-15', description: 'كهرباء', amount: 150, category: 'other', addedBy: 'admin', createdAt: '2026-11-15' },
    ]));
    const snap = buildPeriodSnapshot('2026-11-01');
    expect(snap.salesCount).toBe(2);
    expect(snap.salesTotal).toBe(1500);
    expect(snap.salesProfit).toBe(300);
    expect(snap.expensesTotal).toBe(150);
    expect(snap.netProfit).toBe(150);
  });

  it('يحفظ اللقطة داخل الأرشيف', () => {
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([sale('a', new Date().toISOString(), 800, 80)]));
    archiveCurrentPeriod({ ...buildPeriodSnapshot(), note: 'يدوي' });
    const [entry] = getMonthlyArchive();
    expect(entry.snapshot.salesTotal).toBe(800);
    expect(entry.snapshot.salesCount).toBe(1);
    expect(getMonthlyResetSettings().lastResetDate).toBeTruthy();
  });
});
