import { beforeEach, describe, expect, it } from 'vitest';
import { addWallet, getTransactions, getWallets, recordDefaultWalletMovement, reverseInstallmentContractPayments } from '@/data/walletsData';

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

  it('is idempotent (double delete never reverses twice)', async () => {
    await recordDefaultWalletMovement('deposit', 1000, 'مقدم', 'c4', 'installment_down_payment');
    expect(await reverseInstallmentContractPayments('c4', 'INS-4')).toBe(1000);
    expect(await reverseInstallmentContractPayments('c4', 'INS-4')).toBe(0);
    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(0);
  });
});
