import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SuppliersPage from '@/pages/SuppliersPage';
import { STORAGE_KEYS } from '@/config';

const toast = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'f18-owner', fullName: 'مالك F18', role: 'owner' } }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

describe('F-18 supplier opening-balance acceptance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => cleanup());

  it('shows a documented 1,100 opening balance without inventing a supplier transaction', () => {
    render(<SuppliersPage />);

    fireEvent.click(screen.getByRole('button', { name: 'إضافة مورد' }));
    const dialog = screen.getByRole('dialog');
    const fields = within(dialog).getAllByRole('textbox');
    fireEvent.change(fields[0], { target: { value: 'مورد F18' } });
    fireEvent.change(within(dialog).getByRole('spinbutton'), { target: { value: '1100' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'إضافة' }));

    expect(screen.getByText('مورد F18')).toBeTruthy();
    expect(screen.getAllByText(/١٬١٠٠ ج\.م/).length).toBeGreaterThan(0);
    expect(screen.getByText(/يشمل الأرصدة الافتتاحية والمتبقي على فواتير الشراء/)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SUPPLIER_TRANSACTIONS) ?? '[]')).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'دفع' }));
    const paymentDialog = screen.getByRole('dialog');
    fireEvent.change(within(paymentDialog).getByRole('spinbutton'), { target: { value: '200' } });
    fireEvent.click(within(paymentDialog).getByRole('button', { name: 'تأكيد الدفع' }));

    expect(screen.getAllByText(/٩٠٠ ج\.م/).length).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SUPPLIER_TRANSACTIONS) ?? '[]')).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 'payment', amount: 200, balanceBefore: 1100, balanceAfter: 900 })]),
    );

    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: '✅ تمت الإضافة' }));
  });
});
