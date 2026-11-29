import { beforeEach, describe, expect, it } from 'vitest';
import { addExpense, getExpenses, updateExpense } from '@/data/expensesData';
import { getTransactions, getWallets } from '@/data/walletsData';

const waitForLedger = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('تعديل المصروف يظبط الصندوق', () => {
  beforeEach(() => localStorage.clear());

  it('زيادة المبلغ تسجل سحب بالفرق فقط', async () => {
    const exp = addExpense({ date: '2026-11-29', description: 'كهرباء', amount: 300, category: 'utilities', addedBy: '' });
    await waitForLedger();
    updateExpense(exp.id, { amount: 500 });
    await waitForLedger();

    const tx = await getTransactions();
    expect(tx.map((t) => [t.type, t.subType, t.amount])).toEqual([
      ['withdrawal', 'expense', 300],
      ['withdrawal', 'expense_adjust', 200],
    ]);
    expect((await getWallets()).find((w) => w.isDefault)?.balance).toBe(-500);
    expect(getExpenses()[0].amount).toBe(500);
  });

  it('تخفيض المبلغ يسجل إيداع بالفرق', async () => {
    const exp = addExpense({ date: '2026-11-29', description: 'مواصلات', amount: 400, category: 'transport', addedBy: '' });
    await waitForLedger();
    updateExpense(exp.id, { amount: 150 });
    await waitForLedger();

    const tx = await getTransactions();
    expect(tx.map((t) => [t.type, t.subType, t.amount])).toEqual([
      ['withdrawal', 'expense', 400],
      ['deposit', 'expense_adjust', 250],
    ]);
    expect((await getWallets()).find((w) => w.isDefault)?.balance).toBe(-150);
  });

  it('تعديل الوصف فقط لا يمس الصندوق', async () => {
    const exp = addExpense({ date: '2026-11-29', description: 'وصف قديم', amount: 100, category: 'other', addedBy: '' });
    await waitForLedger();
    updateExpense(exp.id, { description: 'وصف جديد' });
    await waitForLedger();

    expect(await getTransactions()).toHaveLength(1);
    expect(getExpenses()[0].description).toBe('وصف جديد');
  });
});
