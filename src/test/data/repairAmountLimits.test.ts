import { beforeEach, describe, expect, it } from 'vitest';
import { addRepairTicket, getRepairTickets } from '@/data/repairsData';
import { MAX_MONEY_AMOUNT } from '@/domain/money';

const baseTicket = {
  customer_name: 'عميل تجربة',
  device_model: 'Device X',
  device_category: 'mobile',
  status: 'received' as const,
};

beforeEach(() => {
  localStorage.clear();
});

describe('repair ticket amount limits', () => {
  it('accepts a normal ticket', async () => {
    const ticket = await addRepairTicket({ ...baseTicket, package_price: 900, final_cost: 0, deposit_amount: 200 });
    expect(ticket.package_price).toBe(900);
    expect(await getRepairTickets()).toHaveLength(1);
  });

  it('rejects an absurd estimated cost (1e15 EGP)', async () => {
    await expect(addRepairTicket({ ...baseTicket, package_price: 1_000_000_000_000_000 }))
      .rejects.toThrow(/الحد/);
    expect(await getRepairTickets()).toHaveLength(0);
  });

  it('rejects an absurd final cost or deposit', async () => {
    await expect(addRepairTicket({ ...baseTicket, final_cost: 1_000_000_000_000_000 }))
      .rejects.toThrow(/الحد/);
    await expect(addRepairTicket({ ...baseTicket, deposit_amount: 1_000_000_000_000_000 }))
      .rejects.toThrow(/الحد/);
  });

  it('rejects negative amounts and accepts exactly the limit', async () => {
    await expect(addRepairTicket({ ...baseTicket, package_price: -1 })).rejects.toThrow(/سالبة/);
    const ticket = await addRepairTicket({ ...baseTicket, package_price: MAX_MONEY_AMOUNT });
    expect(ticket.package_price).toBe(MAX_MONEY_AMOUNT);
  });
});
