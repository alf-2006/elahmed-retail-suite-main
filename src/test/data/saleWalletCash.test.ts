import { beforeEach, describe, expect, it } from 'vitest';
import { addWallet, getTransactions, getWallets, recordSalePayment, reverseSalePayment } from '@/data/walletsData';

// Regression: the cash drawer must only receive the cash part of a sale.
// A mixed (split) sale used to deposit the full total into the drawer while a
// void reversed only the cash part, leaving the drawer inflated by the card part.
// A card-only sale used to inflate the drawer by the whole invoice.

const saleBase = {
  id: 'sale-split',
  invoiceNumber: 'SAL-100',
  voidedAt: null,
};

describe('sale cash ledger', () => {
  beforeEach(async () => {
    localStorage.clear();
    await addWallet({ name: 'درج الاختبار', balance: 0, icon: '💵', color: 'green', isDefault: true });
  });

  it('deposits only the cash part of a split sale', async () => {
    await recordSalePayment({
      ...saleBase,
      paymentMethod: 'split',
      total: 10500,
      cashAmount: 4000,
      cardAmount: 6500,
    });

    const [txn] = await getTransactions();
    expect(txn).toMatchObject({ type: 'deposit', subType: 'sale_split', amount: 4000 });
    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(4000);
  });

  it('does not touch the drawer for a card-only sale', async () => {
    await recordSalePayment({ ...saleBase, id: 'sale-card', paymentMethod: 'card', total: 22000 });

    expect(await getTransactions()).toHaveLength(0);
    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(0);
  });

  it('voiding a split sale empties the drawer again', async () => {
    const sale = { ...saleBase, paymentMethod: 'split' as const, total: 10500, cashAmount: 4000, cardAmount: 6500 };
    await recordSalePayment(sale);
    await reverseSalePayment(sale);

    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(0);
    const txn = await getTransactions();
    expect(txn.find((t) => t.subType === 'sale_void')?.amount).toBe(4000);
  });

  it('voiding reverses whatever was actually posted for legacy full-total entries', async () => {
    // Old builds deposited the whole total even for split sales.
    await recordSalePayment({ ...saleBase, paymentMethod: 'cash', total: 10500 });
    await reverseSalePayment({
      ...saleBase,
      paymentMethod: 'split',
      total: 10500,
      cashAmount: 4000,
      cardAmount: 6500,
    });

    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(0);
  });

  it('does not reverse twice', async () => {
    const sale = { ...saleBase, paymentMethod: 'cash' as const, total: 800 };
    await recordSalePayment(sale);
    await reverseSalePayment(sale);
    await reverseSalePayment(sale);

    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(0);
    expect((await getTransactions()).filter((t) => t.subType === 'sale_void')).toHaveLength(1);
  });
});
