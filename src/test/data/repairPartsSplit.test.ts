import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { addTicketPart, getRepairParts, getTicketParts, migrateRepairTicketParts } from '@/data/repairsData';

describe('فصل قطع غيار الصيانة عن قطع التذاكر', () => {
  beforeEach(() => localStorage.clear());

  it('ينقل صفوف قطع التذاكر القديمة من مفتاح قطع الغيار لمفتاحها الخاص', async () => {
    localStorage.setItem(STORAGE_KEYS.REPAIR_PARTS, JSON.stringify([
      { id: 'p1', name: 'شاشة', qty: 5, unit_cost: 100 },
      { id: 'tp1', ticket_id: 't1', part_id: 'p1', quantity: 1, unit_price: 150 },
    ]));

    expect(migrateRepairTicketParts()).toBe(1);

    const parts = await getRepairParts();
    expect(parts.map((p) => p.id)).toEqual(['p1']);

    const ticketParts = await getTicketParts('t1');
    expect(ticketParts.map((p) => p.id)).toEqual(['tp1']);

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.REPAIR_TICKET_PARTS) ?? '[]')).toHaveLength(1);
  });

  it('قطع التذاكر الجديدة متتخزنش مع قطع الغيار', async () => {
    await addTicketPart({ ticket_id: 't2', part_id: 'x', quantity: 2 });

    const parts = await getRepairParts();
    expect(parts).toHaveLength(0);
    expect(await getTicketParts('t2')).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.REPAIR_PARTS) ?? '[]')).toHaveLength(0);
  });

  it('تشغيل الترحيل تاني مش بيكرر الصفوف', () => {
    localStorage.setItem(STORAGE_KEYS.REPAIR_PARTS, JSON.stringify([
      { id: 'tp1', ticket_id: 't1', part_id: 'p1', quantity: 1 },
    ]));
    expect(migrateRepairTicketParts()).toBe(1);
    expect(migrateRepairTicketParts()).toBe(0);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.REPAIR_TICKET_PARTS) ?? '[]')).toHaveLength(1);
  });
});
