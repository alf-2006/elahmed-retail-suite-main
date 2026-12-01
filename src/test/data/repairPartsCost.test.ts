import { beforeEach, describe, expect, it } from 'vitest';
import { addRepairTicket, addTicketPart, getRepairTicket, removeTicketPart } from '@/data/repairsData';

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
});

describe('repair ticket parts cost sync', () => {
  it('updates partsCost immediately after adding/removing a part', async () => {
    const ticket = await addRepairTicket({
      customer_name: 'عميل',
      customer_phone: '01000000000',
      device_category: 'mobile',
      device_model: 'iPhone',
      status: 'repairing',
      partsCost: 0,
    });
    const part = await addTicketPart({
      ticket_id: ticket.id,
      part_id: 'custom-test',
      qty: 2,
      unit_cost: 120,
      status: 'used',
      partName: 'شاشة',
    });
    expect((await getRepairTicket(ticket.id))?.partsCost).toBe(240);

    await removeTicketPart(part.id);
    expect((await getRepairTicket(ticket.id))?.partsCost).toBe(0);
  });
});
