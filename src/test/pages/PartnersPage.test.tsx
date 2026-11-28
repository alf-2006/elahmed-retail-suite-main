import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from '@/config';
import PartnersPage from '@/pages/PartnersPage';

const mockConfirm = vi.fn();

vi.mock('@/components/confirm/confirmContext', () => ({
  useConfirm: () => ({ confirm: mockConfirm }),
}));

const partner = (overrides: Record<string, unknown> = {}) => ({
  id: '1',
  name: 'Test Partner',
  phone: '1234567890',
  type: 'supplier',
  balance: 0,
  notes: 'Test notes',
  createdAt: new Date().toISOString(),
  ...overrides,
});

const seed = (partners: unknown[]) =>
  localStorage.setItem(STORAGE_KEYS.PARTNERS, JSON.stringify(partners));

describe('PartnersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockConfirm.mockResolvedValue(true);
  });

  it('renders existing partners with name, phone, type and count', async () => {
    seed([partner({ name: 'Test Partner', phone: '1234567890', type: 'distributor' })]);
    render(<PartnersPage />);

    await waitFor(() => expect(screen.getByText('Test Partner')).toBeInTheDocument());
    expect(screen.getByText('1234567890')).toBeInTheDocument();
    expect(screen.getByText('موزع')).toBeInTheDocument();
    expect(screen.getByText('1 شريك مسجل')).toBeInTheDocument();
  });

  it('renders legacy partners without balance or type without crashing', async () => {
    seed([{ id: 'legacy', name: 'Legacy Partner', phone: '0100', createdAt: '2024-01-01' }]);
    render(<PartnersPage />);

    await waitFor(() => expect(screen.getByText('Legacy Partner')).toBeInTheDocument());
    // Missing balance defaults to 0, missing type defaults to supplier (مورد)
    const balanceRow = screen.getByText('الرصيد الحالي').parentElement;
    expect(balanceRow?.textContent).toMatch(/[٠0]/); // ar-EG may render Arabic-Indic digits
    expect(screen.getByText('مورد')).toBeInTheDocument();
  });

  it('adds a new partner and persists it', async () => {
    seed([]);
    render(<PartnersPage />);

    fireEvent.click(screen.getByRole('button', { name: /إضافة شريك/ }));

    fireEvent.change(screen.getByPlaceholderText('اسم الشريك المسجل'), {
      target: { value: 'New Partner' },
    });
    fireEvent.change(screen.getByPlaceholderText('01xxxxxxxxx'), {
      target: { value: '0987654321' },
    });
    fireEvent.click(screen.getByRole('button', { name: /حفظ الشريك/ }));

    await waitFor(() => expect(screen.getByText('New Partner')).toBeInTheDocument());
    expect(screen.getByText('0987654321')).toBeInTheDocument();
    expect(screen.getByText('1 شريك مسجل')).toBeInTheDocument();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.PARTNERS) || '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe('New Partner');
    expect(stored[0].type).toBe('supplier');
  });

  it('deletes a partner after confirmation', async () => {
    seed([partner()]);
    render(<PartnersPage />);

    await waitFor(() => expect(screen.getByText('Test Partner')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /حذف الشريك Test Partner/ }));

    expect(mockConfirm).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText('Test Partner')).not.toBeInTheDocument());
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.PARTNERS) || '[]')).toEqual([]);
  });

  it('keeps the partner when deletion is cancelled', async () => {
    seed([partner()]);
    mockConfirm.mockResolvedValue(false);
    render(<PartnersPage />);

    await waitFor(() => expect(screen.getByText('Test Partner')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /حذف الشريك Test Partner/ }));

    await waitFor(() => expect(screen.getByText('Test Partner')).toBeInTheDocument());
  });

  it('filters partners by search', async () => {
    seed([partner(), partner({ id: '2', name: 'Other Shop', phone: '555' })]);
    render(<PartnersPage />);

    await waitFor(() => expect(screen.getByText('Test Partner')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText('بحث بالاسم أو الهاتف...'), {
      target: { value: 'Test' },
    });

    expect(screen.getByText('Test Partner')).toBeInTheDocument();
    expect(screen.queryByText('Other Shop')).not.toBeInTheDocument();
  });
});
