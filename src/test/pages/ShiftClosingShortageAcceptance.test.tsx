import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ShiftClosingPage from '@/pages/ShiftClosingPage';
import { STORAGE_KEYS } from '@/config';

const toast = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'f15-user', fullName: 'كاشير F15' } }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

describe('F-15 real shift-closing shortage acceptance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T12:00:00.000Z'));
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([{
      id: 'f15-sale',
      invoiceNumber: 'F15-0001',
      date: '2026-12-06T10:00:00.000Z',
      items: [],
      subtotal: 1000,
      discount: 0,
      total: 1000,
      totalCost: 0,
      grossProfit: 1000,
      marginPct: 100,
      paymentMethod: 'cash',
      employee: 'كاشير F15',
      status: 'active',
      voidedAt: null,
    }]));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the exact shortage amount and cause guidance before and during confirmation', () => {
    render(<ShiftClosingPage />);

    const actualCash = screen.getAllByRole('spinbutton')[1];
    fireEvent.change(actualCash, { target: { value: '800' } });

    expect(screen.getByText('⚠️ عجز')).toBeTruthy();
    expect(screen.getByText(/؜-٢٠٠\s+ج\.م/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'إقفال الوردية الآن' }));
    expect(screen.queryByRole('heading', { name: 'تأكيد الإقفال' })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('أي ملاحظات...'), { target: { value: 'مراجعة فرق نقدي F15' } });
    fireEvent.click(screen.getByRole('button', { name: 'إقفال الوردية الآن' }));

    expect(screen.getByRole('heading', { name: 'تأكيد الإقفال' })).toBeTruthy();
    expect(screen.getByText(/عجز في الصندوق بقيمة ٢٠٠ ج\.م/)).toBeTruthy();
    expect(screen.getByText(/راجع الحركات واكتب سبب الفرق قبل الإقفال/)).toBeTruthy();
  });

  it('labels an overage as زيادة and never as عجز', () => {
    render(<ShiftClosingPage />);

    fireEvent.change(screen.getAllByRole('spinbutton')[1], { target: { value: '1200' } });

    expect(screen.getByText('✅ فائض')).toBeTruthy();
    expect(screen.getByText(/\+٢٠٠\s+ج\.م/)).toBeTruthy();
    expect(screen.queryByText('⚠️ عجز')).toBeNull();
    expect(screen.queryByText(/عجز في الصندوق/)).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('أي ملاحظات...'), { target: { value: 'مراجعة زيادة نقدية F15' } });
    fireEvent.click(screen.getByRole('button', { name: 'إقفال الوردية الآن' }));

    expect(screen.getByRole('heading', { name: 'تأكيد الإقفال' })).toBeTruthy();
    expect(screen.getByText(/زيادة في الصندوق بقيمة ٢٠٠ ج\.م/)).toBeTruthy();
    expect(screen.getByText(/راجع الحركات واكتب سبب الفرق قبل الإقفال/)).toBeTruthy();
    expect(screen.queryByText(/عجز في الصندوق/)).toBeNull();
  });

  it('labels an exact match as مطابق, opens confirmation without notes, and shows no warning', () => {
    render(<ShiftClosingPage />);

    fireEvent.change(screen.getAllByRole('spinbutton')[1], { target: { value: '1000' } });

    expect(screen.getByText('✓ مطابق')).toBeTruthy();
    expect(screen.queryByText('⚠️ عجز')).toBeNull();
    expect(screen.queryByText('✅ فائض')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'إقفال الوردية الآن' }));

    expect(screen.getByRole('heading', { name: 'تأكيد الإقفال' })).toBeTruthy();
    expect(screen.getByText('الرصيد الفعلي مطابق للرصيد المتوقع.')).toBeTruthy();
    expect(screen.queryByText(/عجز في الصندوق/)).toBeNull();
  });
});
