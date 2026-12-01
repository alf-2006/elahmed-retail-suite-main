import { beforeEach, describe, expect, it } from 'vitest';
import { addWallet, getTransactions, getWallets } from '@/data/walletsData';
import { repairTicketPrice, settleRepairTicketWallet } from '@/data/repairPayments';

const ticket = { id: 'repair-9', ticketNumber: 'REP-000009', customerName: 'عميل صيانة' };

describe('settleRepairTicketWallet', () => {
  beforeEach(async () => {
    localStorage.clear();
    await addWallet({ name: 'درج الاختبار', balance: 0, icon: '💵', color: 'green', isDefault: true });
  });

  it('posts the full price when a ticket is created directly as delivered', async () => {
    const result = await settleRepairTicketWallet({
      ticket, status: 'delivered', price: 500, deposit: 200, isNew: true, wasDelivered: false,
    });
    expect(result.depositPosted).toBe(200);
    expect(result.walletDelta).toBe(500);
    expect((await getWallets())[0].balance).toBe(500);
    const txs = await getTransactions();
    expect(txs.filter((t) => t.subType === 'repair_payment').reduce((s, t) => s + t.amount, 0)).toBe(300);
  });

  it('posts only the deposit when a new ticket is still open', async () => {
    const result = await settleRepairTicketWallet({
      ticket, status: 'repairing', price: 500, deposit: 200, isNew: true,
    });
    expect(result.walletDelta).toBe(200);
    expect((await getWallets())[0].balance).toBe(200);
  });

  it('returns all collected cash when a delivered ticket is reopened', async () => {
    await settleRepairTicketWallet({ ticket, status: 'delivered', price: 500, deposit: 200, isNew: true });
    const reopen = await settleRepairTicketWallet({
      ticket, status: 'repairing', price: 500, isNew: false, wasDelivered: true,
    });
    expect(reopen.reopened).toBe(true);
    expect(reopen.walletDelta).toBe(-500);
    expect((await getWallets())[0].balance).toBe(0);
    const txs = await getTransactions();
    expect(txs.filter((t) => t.subType === 'repair_adjustment').reduce((s, t) => s + t.amount, 0)).toBe(500);
  });

  it('does nothing for an open ticket that stays open', async () => {
    const result = await settleRepairTicketWallet({ ticket, status: 'ready', price: 700, isNew: false, wasDelivered: false });
    expect(result.walletDelta).toBe(0);
    expect(await getTransactions()).toHaveLength(0);
  });
});

describe('repairTicketPrice', () => {
  it('prefers final cost then package then expected cost', () => {
    expect(repairTicketPrice({ final_cost: 400, package_price: 300, expected_cost: 100 })).toBe(400);
    expect(repairTicketPrice({ final_cost: 0, package_price: 300, expected_cost: 100 })).toBe(300);
    expect(repairTicketPrice({})).toBe(0);
  });
});
