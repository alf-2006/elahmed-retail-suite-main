import { beforeEach, describe, expect, it } from 'vitest';
import { addWallet, getInstallmentPostedCash, getTransactions, getWallets, recordDefaultWalletMovement, recordInstallmentCashReceipt, reverseInstallmentContractPayments, updateWallet } from '@/data/walletsData';

// Regression: deleting an installment contract used to restore the stock but
// leave the down payment and every paid installment inside the cash drawer.
describe('installment contract wallet reversal', () => {
  beforeEach(async () => {
    localStorage.clear();
    await addWallet({ name: 'درج الاختبار', balance: 0, icon: '💵', color: 'green', isDefault: true });
  });

  it('reverses down payment and every payment of the deleted contract', async () => {
    await recordDefaultWalletMovement('deposit', 3000, 'مقدم عقد INS-1', 'c1', 'installment_down_payment');
    await recordDefaultWalletMovement('deposit', 2000, 'قسط عقد INS-1', 'c1:p1', 'installment_payment');
    await recordDefaultWalletMovement('deposit', 1250, 'قسط عقد INS-1', 'c1:p2', 'installment_payment');
    await recordDefaultWalletMovement('deposit', 999, 'قسط عقد آخر', 'c2:p1', 'installment_payment');

    const reversed = await reverseInstallmentContractPayments('c1', 'INS-0001');

    expect(reversed).toBe(6250);
    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(999);
    const reversal = (await getTransactions()).find((t) => t.subType === 'installment_contract_deleted');
    expect(reversal).toMatchObject({ type: 'withdrawal', amount: 6250, reference: 'c1' });
  });

  it('does nothing when the contract never posted money', async () => {
    expect(await reverseInstallmentContractPayments('c3', 'INS-0003')).toBe(0);
    expect(await getTransactions()).toHaveLength(0);
  });

  it('reverses each deposit from the wallet that actually received it', async () => {
    const [first] = await getWallets();
    const second = await addWallet({ name: 'خزنة تانية', balance: 0, icon: '🏦', color: 'blue', isDefault: false });
    await recordDefaultWalletMovement('deposit', 1000, 'مقدم', 'c5', 'installment_down_payment');
    // وقت الدفعة التانية كانت خزنة تانية هي الافتراضية
    await updateWallet(first.id, { isDefault: false });
    await updateWallet(second.id, { isDefault: true });
    await recordDefaultWalletMovement('deposit', 500, 'قسط على خزنة تانية', 'c5:p1', 'installment_payment');
    // بعدها رجعنا الأولى افتراضية
    await updateWallet(second.id, { isDefault: false });
    await updateWallet(first.id, { isDefault: true });

    const reversed = await reverseInstallmentContractPayments('c5', 'INS-5');
    expect(reversed).toBe(1500);
    const after = await getWallets();
    expect(after.find(w => w.id === first.id)!.balance).toBe(0);
    expect(after.find(w => w.id === second.id)!.balance).toBe(0);
    const reversals = (await getTransactions()).filter((t) => t.subType === 'installment_contract_deleted');
    expect(reversals).toHaveLength(2);
    expect(reversals.map(t => t.amount)).toEqual(expect.arrayContaining([500, 1000]));
  });
  it('is idempotent (double delete never reverses twice)', async () => {
    await recordDefaultWalletMovement('deposit', 1000, 'مقدم', 'c4', 'installment_down_payment');
    expect(await reverseInstallmentContractPayments('c4', 'INS-4')).toBe(1000);
    expect(await reverseInstallmentContractPayments('c4', 'INS-4')).toBe(0);
    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(0);
  });

  it('posts one receipt for a duplicate collection click and excludes financed balance', async () => {
    await recordInstallmentCashReceipt('c6', 2000, 'مقدم', 'c6', 'installment_down_payment');
    await recordInstallmentCashReceipt('c6', 2000, 'مقدم مكرر', 'c6', 'installment_down_payment');
    await recordInstallmentCashReceipt('c6', 500, 'قسط', 'c6:p1', 'installment_payment');
    const receipts = (await getTransactions()).filter((transaction) =>
      transaction.subType === 'installment_down_payment' || transaction.subType === 'installment_payment');
    expect(receipts).toHaveLength(2);
    expect(await getInstallmentPostedCash('c6')).toBe(2500);
    expect((await getWallets())[0].balance).toBe(2500);
  });
});
