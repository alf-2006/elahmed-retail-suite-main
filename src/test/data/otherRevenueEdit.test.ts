import { beforeEach, describe, expect, it } from 'vitest';
import {
  addOtherRevenue,
  deleteOtherRevenue,
  getOtherRevenues,
  updateOtherRevenue,
} from '@/data/otherRevenueData';
import { getTransactions, getWallets } from '@/data/walletsData';

const waitForLedger = () => new Promise((resolve) => setTimeout(resolve, 60));
const defaultBalance = async () =>
  (await getWallets()).find((wallet) => wallet.isDefault)?.balance;

describe('تعديل الإيراد الآخر يظبط الصندوق', () => {
  beforeEach(() => localStorage.clear());

  it('تخفيض المبلغ يسحب الفرق من الصندوق', async () => {
    const revenue = addOtherRevenue({
      date: '2026-11-29',
      description: 'عمولة',
      amount: 1000,
      category: 'commissions',
      addedBy: '',
    });
    await waitForLedger();
    updateOtherRevenue(revenue.id, { amount: 400 });
    await waitForLedger();
    const tx = await getTransactions();
    expect(tx.map((t) => [t.type, t.subType, t.amount])).toEqual([
      ['deposit', 'other_revenue', 1000],
      ['withdrawal', 'other_revenue_adjust', 600],
    ]);
    expect(await defaultBalance()).toBe(400);
  });

  it('حذف الإيراد بعد تعديله يعكس المبلغ المتبقي فقط (لا فرق نقدي)', async () => {
    const revenue = addOtherRevenue({
      date: '2026-11-29',
      description: 'إيجار',
      amount: 1000,
      category: 'rent',
      addedBy: '',
    });
    await waitForLedger();
    updateOtherRevenue(revenue.id, { amount: 400 });
    await waitForLedger();
    deleteOtherRevenue(revenue.id);
    await waitForLedger();
    expect(await defaultBalance()).toBe(0);
    expect(getOtherRevenues()).toHaveLength(0);
  });

  it('تعديل الوصف فقط لا يمس الصندوق', async () => {
    const revenue = addOtherRevenue({
      date: '2026-11-29',
      description: 'قديم',
      amount: 100,
      category: 'other',
      addedBy: '',
    });
    await waitForLedger();
    updateOtherRevenue(revenue.id, { description: 'جديد' });
    await waitForLedger();
    expect(await getTransactions()).toHaveLength(1);
  });
});
