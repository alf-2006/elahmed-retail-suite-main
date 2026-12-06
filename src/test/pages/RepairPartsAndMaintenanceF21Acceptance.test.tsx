import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import RepairPartsPage from '@/pages/RepairPartsPage';
import Maintenance from '@/pages/Maintenance';
import { STORAGE_KEYS } from '@/config';
import { mobileSparePartsDB } from '@/data/subInventoryData';
import { getRepairParts, getRepairTickets, getTicketParts } from '@/data/repairsData';

const toast = vi.fn();

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/lib/printHtml', () => ({ printHtml: vi.fn() }));

describe('F-21 real repair-parts and maintenance UI acceptance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
  });

  afterEach(() => cleanup());

  it('creates a repair part through the real page, persists it, and reloads it after remount', async () => {
    const first = render(<RepairPartsPage />);

    fireEvent.click(await screen.findByTestId('repair-parts-add'));
    fireEvent.change(screen.getByTestId('repair-parts-name'), { target: { value: 'شاشة F21' } });
    fireEvent.change(screen.getByTestId('repair-parts-category'), { target: { value: 'شاشات' } });
    fireEvent.change(screen.getByTestId('repair-parts-qty'), { target: { value: '4' } });
    fireEvent.change(screen.getByTestId('repair-parts-unit-cost'), { target: { value: '800' } });
    fireEvent.change(screen.getByTestId('repair-parts-selling-price'), { target: { value: '1200' } });
    fireEvent.click(screen.getByTestId('repair-parts-save'));

    await waitFor(() => expect(screen.queryByTestId('repair-parts-form-modal')).toBeNull());
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: '✅ تم الإضافة' }));
    expect(screen.getByText('شاشة F21')).toBeInTheDocument();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPAIR_PARTS) ?? '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ name: 'شاشة F21', category: 'شاشات', qty: 4, unit_cost: 800, selling_price: 1200 });
    await expect(getRepairParts()).resolves.toHaveLength(1);

    first.unmount();
    render(<RepairPartsPage />);
    expect(await screen.findByText('شاشة F21')).toBeInTheDocument();
  });

  it('keeps the real repair-part form open and shows an error when storage rejects persistence', async () => {
    render(<RepairPartsPage />);
    fireEvent.click(await screen.findByTestId('repair-parts-add'));
    fireEvent.change(screen.getByTestId('repair-parts-name'), { target: { value: 'قطعة لا يجب حفظها' } });

    const originalSetItem = localStorage.setItem;
    let injected = true;
    localStorage.setItem = ((key: string, value: string) => {
      if (injected && key === STORAGE_KEYS.REPAIR_PARTS) {
        injected = false;
        throw new DOMException('quota exceeded', 'QuotaExceededError');
      }
      return originalSetItem.call(localStorage, key, value);
    }) as typeof localStorage.setItem;

    fireEvent.click(screen.getByTestId('repair-parts-save'));

    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'خطأ', variant: 'destructive' })));
    expect(screen.getByTestId('repair-parts-form-modal')).toBeInTheDocument();
    expect(screen.queryByText('قطعة لا يجب حفظها')).toBeNull();
    expect(await getRepairParts()).toHaveLength(0);
    localStorage.setItem = originalSetItem;
  });

  it('creates a real maintenance ticket, blocks parts before save, then links a stock part and deducts inventory', async () => {
    const seeded = mobileSparePartsDB.add({
      name: 'بطارية F21',
      category: 'بطاريات',
      quantity: 3,
      minStock: 1,
      costPrice: 250,
      salePrice: 400,
      condition: 'new',
    });

    render(<Maintenance />);
    fireEvent.click(await screen.findByTestId('maintenance-create-ticket'));

    expect(screen.queryByRole('button', { name: 'إضافة القطعة' })).toBeNull();
    expect(screen.queryByText('بطارية F21')).toBeNull();

    fireEvent.change(screen.getByTestId('maintenance-customer-name'), { target: { value: 'عميل F21' } });
    fireEvent.change(screen.getByTestId('maintenance-device-model'), { target: { value: 'iPhone F21' } });
    fireEvent.click(screen.getByTestId('maintenance-save'));

    await waitFor(() => expect(screen.queryByTestId('maintenance-form-modal')).toBeNull());
    const tickets = await getRepairTickets();
    expect(tickets).toHaveLength(1);
    const ticket = tickets[0];
    expect(ticket.customer_name).toBe('عميل F21');

    const editButton = await screen.findByTitle('تعديل');
    fireEvent.click(editButton);
    const modal = await screen.findByTestId('maintenance-form-modal');
    const selects = within(modal).getAllByRole('combobox');
    const inventorySelect = selects[selects.length - 1];
    await waitFor(() => expect(within(inventorySelect).getByRole('option', { name: /بطارية F21/ })).toBeInTheDocument());
    fireEvent.change(inventorySelect, { target: { value: seeded.id } });
    fireEvent.click(within(modal).getByRole('button', { name: 'إضافة القطعة' }));

    await waitFor(() => expect(within(modal).getByText('بطارية F21')).toBeInTheDocument());
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'تمت إضافة القطعة' }));

    const ticketParts = await getTicketParts(ticket.id);
    expect(ticketParts).toHaveLength(1);
    expect(ticketParts[0]).toMatchObject({
      ticket_id: ticket.id,
      part_id: seeded.id,
      partName: 'بطارية F21',
      qty: 1,
      unit_cost: 400,
      source: 'accessories',
    });
    expect(mobileSparePartsDB.get().find((part) => part.id === seeded.id)?.quantity).toBe(2);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.REPAIR_TICKET_PARTS) ?? '[]')).toHaveLength(1);
  });
});
