import { beforeEach, describe, expect, it } from 'vitest';
import { addWallet, getTransactions, getWallets, recordDefaultWalletMovement, reverseRepairTicketPayments, syncRepairTicketPayment } from '@/data/walletsData';

const ticket = { id: 'repair-1', ticketNumber: 'REP-000009', customerName: 'عميل صيانة' };

// Regression: changing the final price of a delivered repair ticket used to
// update the revenue record only, leaving the cash drawer short (or over).
describe('repair ticket wallet sync', () => {
  beforeEach(async () => {
    localStorage.clear();
    await addWallet({ name: 'درج الاختبار', balance: 0, icon: '💵', color: 'green', isDefault: true });
  });

  it('posts only the remainder when a ticket with a deposit is delivered', async () => {
    await recordDefaultWalletMovement('deposit', 200, 'عربون', ticket.id, 'repair_deposit');
    expect(await syncRepairTicketPayment(ticket, 800)).toBe(600);
    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(800);
  });

  it('collects the difference when the final price of a delivered ticket goes up', async () => {
    await recordDefaultWalletMovement('deposit', 200, 'عربون', ticket.id, 'repair_deposit');
    await syncRepairTicketPayment(ticket, 800);
    expect(await syncRepairTicketPayment(ticket, 1000)).toBe(200);
    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(1000);
  });

  it('withdraws the difference when the final price goes down', async () => {
    await recordDefaultWalletMovement('deposit', 200, 'عربون', ticket.id, 'repair_deposit');
    await syncRepairTicketPayment(ticket, 800);
    expect(await syncRepairTicketPayment(ticket, 650)).toBe(-150);
    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(650);
  });

  it('does nothing when the price did not change (no double posting)', async () => {
    await recordDefaultWalletMovement('deposit', 200, 'عربون', ticket.id, 'repair_deposit');
    await syncRepairTicketPayment(ticket, 800);
    expect(await syncRepairTicketPayment(ticket, 800)).toBe(0);
    expect((await getTransactions()).filter((t) => t.subType === 'repair_payment')).toHaveLength(1);
  });

  it('reverses everything when the ticket is deleted', async () => {
    await recordDefaultWalletMovement('deposit', 200, 'عربون', ticket.id, 'repair_deposit');
    await syncRepairTicketPayment(ticket, 800);
    expect(await reverseRepairTicketPayments(ticket.id, ticket.ticketNumber)).toBe(800);
    const [wallet] = await getWallets();
    expect(wallet.balance).toBe(0);
    expect(await reverseRepairTicketPayments(ticket.id, ticket.ticketNumber)).toBe(0);
  });
});
