import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PurchaseInvoicesPage from '@/pages/PurchaseInvoicesPage';
import { addSupplier, getSupplierTransactions, getSuppliers } from '@/data/suppliersData';
import { getPurchaseInvoices } from '@/data/purchaseInvoicesData';

const effects = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: effects.toast }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { fullName: 'مختبر F13' } }) }));
vi.mock('@/components/confirm/confirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn() }) }));

function snapshotStorage() {
  return Object.fromEntries(Array.from({ length: localStorage.length }, (_, index) => {
    const key = localStorage.key(index)!;
    return [key, localStorage.getItem(key)];
  }));
}

beforeEach(() => {
  localStorage.clear();
  effects.toast.mockReset();
  addSupplier({ name: 'مورد F13', balance: 0 });
});

afterEach(cleanup);

describe('F-13r1 unlinked purchase acceptance — real UI', () => {
  it('shows the non-stock warning and rejects it without invoice, supplier debt, or stock mutation', () => {
    const before = snapshotStorage();
    const supplier = getSuppliers().find((item) => item.name === 'مورد F13');
    expect(supplier).toBeDefined();

    render(<PurchaseInvoicesPage />);
    fireEvent.click(screen.getByRole('button', { name: /فاتورة جديدة/ }));
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: supplier!.id } });
    fireEvent.click(screen.getByRole('button', { name: /التالي/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'اسم المنتج في البند 1' }), { target: { value: 'خدمة غير مربوطة' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'السعر في البند 1' }), { target: { value: '250' } });

    expect(screen.getByText('بند حر / خدمة أو مصروف — لا يزيد المخزون')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /التالي/ }));
    fireEvent.click(screen.getByRole('button', { name: /^حفظ$/ }));

    const review = screen.getByRole('dialog', { name: 'مراجعة أثر المخزون قبل الحفظ' });
    expect(review).toHaveTextContent('بند حر / خدمة أو مصروف — لا يزيد المخزون');
    expect(review).toHaveTextContent('كل البنود تدخل إجمالي الفاتورة ودين المورد');

    fireEvent.click(screen.getByRole('button', { name: 'العودة للتعديل' }));

    expect(screen.queryByRole('dialog', { name: 'مراجعة أثر المخزون قبل الحفظ' })).not.toBeInTheDocument();
    expect(getPurchaseInvoices()).toHaveLength(0);
    expect(getSupplierTransactions(supplier!.id)).toHaveLength(0);
    expect(getSuppliers().find((item) => item.id === supplier!.id)?.balance).toBe(0);
    expect(snapshotStorage()).toEqual(before);
    console.log('F13r1 REAL UI REJECT: unlinked item warning visible; review cancelled; no invoice, supplier debt, transaction, or stock mutation');
  });
});
