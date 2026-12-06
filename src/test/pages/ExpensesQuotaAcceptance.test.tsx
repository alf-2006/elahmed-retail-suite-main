import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Expenses from '@/pages/Expenses';

const effects = vi.hoisted(() => ({
  addExpense: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/data/expensesData', () => ({
  getExpenses: () => [],
  addExpense: effects.addExpense,
  updateExpense: vi.fn(),
  deleteExpense: vi.fn(),
  getExpenseCategoryLabel: () => 'أخرى',
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: effects.toast }) }));
vi.mock('@/components/confirm/confirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn() }) }));
vi.mock('@/services/excelService', () => ({
  exportToExcel: vi.fn(),
  EXPENSE_COLUMNS: [],
  prepareExpensesForExport: (value: unknown) => value,
}));

describe('Expenses quota acceptance on the real page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    effects.addExpense.mockImplementation(() => {
      throw new Error('تعذر حفظ عداد الفاتورة بسبب امتلاء مساحة التخزين.');
    });
  });

  it('shows the counter quota error and keeps the entry dialog open without a saved row', () => {
    render(<Expenses />);
    fireEvent.click(screen.getByRole('button', { name: 'إضافة مصروف' }));
    fireEvent.change(screen.getByPlaceholderText('مثال: إيجار الشهر'), { target: { value: 'مصروف اختبار' } });
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: /^إضافة$/ }));

    expect(effects.addExpense).toHaveBeenCalledTimes(1);
    expect(effects.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'خطأ',
      description: expect.stringContaining('عداد الفاتورة'),
      variant: 'destructive',
    }));
    expect(screen.getByRole('heading', { name: 'إضافة مصروف' })).toBeInTheDocument();
    expect(screen.getByText('لا توجد مصروفات')).toBeInTheDocument();
  });
});
