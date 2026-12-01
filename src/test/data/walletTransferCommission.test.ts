import { beforeEach, describe, expect, it } from 'vitest';
import { addWallet, deleteWallet, deposit, getTransactions, getWallets, postExpenseAdjustment, transfer } from '@/data/walletsData';

// Regression: the transfer commission used to be withdrawn from the source
// wallet only, without any matching deposit, so the money silently vanished
// from the total balance. The commission must be credited to the destination
// wallet, exactly like POS transfer commissions.
describe('internal wallet transfer commission', () => {
  beforeEach(async () => {
    localStorage.clear();
    const [cash] = await getWallets();
    await deposit(cash.id, 10000, 'رصيد افتتاحي للاختبار');
    await addWallet({ name: 'محفظة فودافون كاش', balance: 0, icon: '💵', color: 'blue', isDefault: false });
  });

  it('credits the commission to the destination wallet', async () => {
    const [cash, vodafone] = await getWallets();
    await transfer(cash.id, vodafone.id, 1000, 'تحويل اختبار', {
      commission: 10,
      providerName: 'فودافون كاش',
    });
    const [cashAfter, vodafoneAfter] = await getWallets();
    expect(cashAfter.balance).toBe(8990);
    expect(vodafoneAfter.balance).toBe(1010);
    const txns = await getTransactions();
    expect(txns.find((t) => t.subType === 'transfer_commission' && t.type === 'withdrawal')?.amount).toBe(10);
    expect(txns.find((t) => t.subType === 'transfer_commission' && t.type === 'transfer_in')?.amount).toBe(10);
  });

  it('keeps the total balance unchanged when a commission is charged', async () => {
    const [cash, vodafone] = await getWallets();
    const before = cash.balance + vodafone.balance;
    await transfer(cash.id, vodafone.id, 500, 'تحويل اختبار', { commission: 25 });
    const [cashAfter, vodafoneAfter] = await getWallets();
    expect(cashAfter.balance + vodafoneAfter.balance).toBe(before - 25 + 25);
    expect(cashAfter.balance + vodafoneAfter.balance).toBe(before);
  });

  it('does not add a commission movement when there is no commission', async () => {
    const [cash, vodafone] = await getWallets();
    await transfer(cash.id, vodafone.id, 700, 'تحويل بدون عمولة');
    const txns = await getTransactions();
    expect(txns.filter((t) => t.subType === 'transfer_commission')).toHaveLength(0);
  });

  it('rejects a transfer when amount plus commission exceeds the source balance', async () => {
    const [cash, vodafone] = await getWallets();
    await expect(
      transfer(cash.id, vodafone.id, 9950, 'تحويل كبير', { commission: 100 }),
    ).rejects.toThrow(/غير كافٍ/);
    const [cashAfter, vodafoneAfter] = await getWallets();
    expect(cashAfter.balance).toBe(10000);
    expect(vodafoneAfter.balance).toBe(0);
  });
  it('throws when a wallet is missing instead of silently doing nothing', async () => {
    const [cash] = await getWallets();
    await expect(transfer(cash.id, 'missing-wallet', 10, 'اختبار')).rejects.toThrow();
    await expect(transfer('missing-wallet', cash.id, 10, 'اختبار')).rejects.toThrow();
    expect((await getWallets())[0].balance).toBe(10000);
  });
  it('shares one reference across every leg of the transfer', async () => {
    const [cash, vodafone] = await getWallets();
    await transfer(cash.id, vodafone.id, 100, 'اختبار مرجع', { commission: 5 });
    const legs = (await getTransactions()).filter((t) => t.subType === 'transfer' || t.subType === 'transfer_commission');
    expect(new Set(legs.map((t) => t.reference)).size).toBe(1);
  });
  it('refuses to delete a wallet that has transaction history', async () => {
    const [cash, vodafone] = await getWallets();
    await transfer(cash.id, vodafone.id, 100, 'اختبار الحذف');
    await transfer(vodafone.id, cash.id, 100, 'إرجاع الرصيد');
    await expect(deleteWallet(vodafone.id)).rejects.toThrow(/حركات/);
  });
  it('does not post an expense adjustment when the original expense was never posted', async () => {
    const before = await getTransactions();
    await postExpenseAdjustment(
      { id: 'never-posted-expense', description: 'مصروف', amount: 100 },
      { id: 'never-posted-expense', description: 'مصروف', amount: 150 },
    );
    expect(await getTransactions()).toHaveLength(before.length);
  });
});
