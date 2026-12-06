import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InvoicesTab from '@/components/settings/tabs/InvoicesTab';
import DangerTab from '@/components/settings/tabs/DangerTab';
import CustomerSelector from '@/components/pos/CustomerSelector';
import { STORAGE_KEYS } from '@/config';

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  clearAllData: vi.fn(),
  customers: [
    { id: 'c-1', name: 'أحمد علي', phone: '01000000001', email: 'ahmed@example.com' },
    { id: 'c-2', name: 'منى حسن', phone: '01000000002', email: 'mona@example.com' },
  ],
}));

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/data/monthlyResetData', () => ({ clearAllData: mocks.clearAllData }));
vi.mock('@/data/customersData', () => ({
  getCustomers: () => mocks.customers,
  addCustomer: vi.fn(),
}));

afterEach(() => cleanup());
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe('narrow UI acceptance for remaining inventory items', () => {
  it('F-26 saves invoice template settings, shows toast, and reloads the saved value', () => {
    const first = render(<InvoicesTab />);
    const footer = screen.getByDisplayValue('شكراً لتعاملكم معنا');
    fireEvent.change(footer, { target: { value: 'إيصال معتمد — فرع القاهرة' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ إعدادات قالب الفاتورة' }));

    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: '✅ تم حفظ إعدادات الفواتير' }));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.INVOICE_SETTINGS)!).footerMessage)
      .toBe('إيصال معتمد — فرع القاهرة');

    first.unmount();
    render(<InvoicesTab />);
    expect(screen.getByDisplayValue('إيصال معتمد — فرع القاهرة')).toBeInTheDocument();
  });

  it('F-28 requires the explicit warning phrase, supports cancel without clearing, then clears', () => {
    const onDataCleared = vi.fn();
    render(<DangerTab onDataCleared={onDataCleared} />);
    fireEvent.click(screen.getByRole('button', { name: 'مسح كل البيانات' }));
    expect(screen.getByText(/هذا الإجراء/)).toBeInTheDocument();
    expect(mocks.clearAllData).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'إلغاء' }));
    expect(screen.getByRole('button', { name: 'مسح كل البيانات' })).toBeInTheDocument();
    expect(mocks.clearAllData).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'مسح كل البيانات' }));
    fireEvent.change(screen.getByPlaceholderText('امسح كل شيء'), { target: { value: 'امسح كل شيء' } });
    fireEvent.click(screen.getByRole('button', { name: /نعم، امسح الكل/ }));
    expect(mocks.clearAllData).toHaveBeenCalledTimes(1);
    expect(onDataCleared).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: '🗑️ تم مسح جميع البيانات' }));
  });

  it('F-32 searches by customer name and passes the selected customer to POS', async () => {
    const onChange = vi.fn();
    render(<CustomerSelector selected={{ id: '__cash__', name: 'عميل نقدي' }} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /عميل نقدي/ }));
    const search = screen.getByPlaceholderText('بحث بالاسم أو الهاتف...');
    fireEvent.change(search, { target: { value: 'أحمد' } });
    expect(screen.getByRole('button', { name: /أحمد علي/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /منى حسن/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /أحمد علي/ }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ id: 'c-1', name: 'أحمد علي', phone: '01000000001' }));
  });
});
