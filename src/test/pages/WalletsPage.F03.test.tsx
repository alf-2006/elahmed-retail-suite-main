import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import WalletsPage from '@/pages/WalletsPage';

const { confirm, deposit, getWallets, getTransactions } = vi.hoisted(() => ({
  confirm: vi.fn(),
  deposit: vi.fn(),
  getWallets: vi.fn(),
  getTransactions: vi.fn(),
}));

vi.mock('@/data/walletsData', () => ({
  getWallets,
  getTransactions,
  addWallet: vi.fn(),
  deleteWallet: vi.fn(),
  deposit,
  withdraw: vi.fn(),
  transfer: vi.fn(),
}));

vi.mock('@/components/confirm/confirmContext', () => ({
  useConfirm: () => ({ confirm }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const wallet = {
  id: 'wallet-cash',
  name: 'الصندوق',
  balance: 1000,
  icon: '💵',
  color: 'green',
  isDefault: true,
  createdAt: '2026-12-05T10:00:00.000Z',
};

function renderPage() {
  getWallets.mockResolvedValue([wallet]);
  getTransactions.mockResolvedValue([]);
  return render(<WalletsPage />);
}

describe('WalletsPage F-03 deposit confirmation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    confirm.mockResolvedValue(false);
    deposit.mockResolvedValue(undefined);
  });

  it('does not record a deposit when the independent confirmation is cancelled', async () => {
    renderPage();

    await screen.findByText('الصندوق');
    fireEvent.click(screen.getAllByRole('button', { name: 'إيداع' })[0]);
    const dialog = screen.getByRole('dialog', { name: 'إيداع في الصندوق' });
    fireEvent.change(within(dialog).getByPlaceholderText('0.00'), { target: { value: '500' } });
    fireEvent.change(within(dialog).getByPlaceholderText('سبب العملية...'), { target: { value: 'اختبار إيداع' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'تأكيد' }));

    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.objectContaining({
      title: 'تأكيد الإيداع',
      confirmLabel: 'تسجيل الإيداع',
      cancelLabel: 'إلغاء',
    })));
    expect(deposit).not.toHaveBeenCalled();
  });

  it('records the deposit only after the independent confirmation is accepted', async () => {
    confirm.mockResolvedValue(true);
    renderPage();

    await screen.findByText('الصندوق');
    fireEvent.click(screen.getAllByRole('button', { name: 'إيداع' })[0]);
    const dialog = screen.getByRole('dialog', { name: 'إيداع في الصندوق' });
    fireEvent.change(within(dialog).getByPlaceholderText('0.00'), { target: { value: '500' } });
    fireEvent.change(within(dialog).getByPlaceholderText('سبب العملية...'), { target: { value: 'اختبار إيداع' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'تأكيد' }));

    await waitFor(() => expect(deposit).toHaveBeenCalledWith('wallet-cash', 500, 'اختبار إيداع'));
    expect(confirm).toHaveBeenCalledTimes(1);
  });
});
