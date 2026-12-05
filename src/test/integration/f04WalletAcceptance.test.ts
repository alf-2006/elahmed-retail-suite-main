import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { deposit, getTransactions, getWallets, withdraw } from '@/data/walletsData';

describe('F-04 wallet balance acceptance', () => {
  beforeEach(() => localStorage.clear());

  it('updates the ledger-backed balance after deposit and withdrawal, including a fresh read', async () => {
    const [wallet] = await getWallets();
    expect(wallet.isDefault).toBe(true);
    expect(wallet.balance).toBe(0);

    await deposit(wallet.id, 5000, 'إيداع قبول F-04', 'f04-deposit', 'manual_deposit');
    const afterDeposit = (await getWallets()).find((item) => item.id === wallet.id);
    expect(afterDeposit?.balance).toBe(5000);

    await withdraw(wallet.id, 1200, 'سحب قبول F-04', 'f04-withdrawal', 'manual_withdrawal');

    // A fresh data-layer read is the reload-equivalent for the Web/localStorage path.
    const afterWithdrawal = (await getWallets()).find((item) => item.id === wallet.id);
    expect(afterWithdrawal?.balance).toBe(3800);

    const transactions = await getTransactions(wallet.id);
    expect(transactions).toEqual(expect.arrayContaining([
      expect.objectContaining({ reference: 'f04-deposit', type: 'deposit', amount: 5000 }),
      expect.objectContaining({ reference: 'f04-withdrawal', type: 'withdrawal', amount: 1200 }),
    ]));

    // The persisted wallet metadata is not used as a stale balance cache.
    const persistedWallets = JSON.parse(localStorage.getItem(STORAGE_KEYS.WALLETS) || '[]');
    expect(persistedWallets.find((item: { id: string }) => item.id === wallet.id)?.balance).toBe(0);
  });
});
