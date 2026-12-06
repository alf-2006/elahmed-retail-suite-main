import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PurchaseInvoicesPage from '@/pages/PurchaseInvoicesPage';
import { addSupplier, getSupplierTransactions, getSuppliers } from '@/data/suppliersData';
import { getPurchaseInvoices } from '@/data/purchaseInvoicesData';
import { getAllMovements } from '@/repositories/stockRepository';
import { STORAGE_KEYS } from '@/config';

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

  it('confirms a free-text line as a service expense with a real invoice and supplier debt, never stock', () => {
    addSupplier({ name: 'مورد F13 قبول', balance: 0 });
    const supplier = getSuppliers().find((item) => item.name === 'مورد F13 قبول');
    expect(supplier).toBeDefined();
    const stockBefore = Object.fromEntries([
      STORAGE_KEYS.PRODUCTS,
      STORAGE_KEYS.BATCHES,
      STORAGE_KEYS.STOCK_MOVEMENTS,
    ].map((key) => [key, localStorage.getItem(key)]));

    render(<PurchaseInvoicesPage />);
    fireEvent.click(screen.getByRole('button', { name: /فاتورة جديدة/ }));
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: supplier!.id } });
    fireEvent.click(screen.getByRole('button', { name: /التالي/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'اسم المنتج في البند 1' }), { target: { value: 'خدمة تركيب' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'السعر في البند 1' }), { target: { value: '250' } });
    expect(screen.getByText('بند حر / خدمة أو مصروف — لا يزيد المخزون')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /التالي/ }));
    fireEvent.click(screen.getByRole('button', { name: /^حفظ$/ }));

    const review = screen.getByRole('dialog', { name: 'مراجعة أثر المخزون قبل الحفظ' });
    expect(review).toHaveTextContent('إجمالي الفاتورة');
    expect(review).toHaveTextContent('٢٥٠');
    expect(review).toHaveTextContent('بند حر / خدمة أو مصروف — لا يزيد المخزون');
    fireEvent.click(screen.getByRole('button', { name: 'تأكيد وحفظ الفاتورة' }));

    const invoices = getPurchaseInvoices();
    const invoice = invoices[0];
    expect(screen.queryByRole('dialog', { name: 'مراجعة أثر المخزون قبل الحفظ' })).not.toBeInTheDocument();
    expect(invoices).toHaveLength(1);
    expect(invoice).toMatchObject({ totalAmount: 250, paidAmount: 0, remaining: 250, supplierId: supplier!.id });
    expect(invoice.items).toHaveLength(1);
    expect(invoice.items[0]).toMatchObject({ productName: 'خدمة تركيب', category: 'خدمة/مصروف', quantity: 1, unitPrice: 250 });
    expect(invoice.items[0].productId).toBeUndefined();
    expect(getSuppliers().find((item) => item.id === supplier!.id)?.balance).toBe(250);
    expect(getSupplierTransactions(supplier!.id)).toHaveLength(1);
    expect(getSupplierTransactions(supplier!.id)[0]).toMatchObject({ type: 'purchase', amount: 250 });
    expect(getAllMovements()).toHaveLength(0);
    expect(localStorage.getItem(STORAGE_KEYS.BATCHES)).toBe(stockBefore[STORAGE_KEYS.BATCHES]);
    expect(localStorage.getItem(STORAGE_KEYS.STOCK_MOVEMENTS)).toBe(stockBefore[STORAGE_KEYS.STOCK_MOVEMENTS]);
    expect(localStorage.getItem(STORAGE_KEYS.PRODUCTS)).toBe(stockBefore[STORAGE_KEYS.PRODUCTS]);
    console.log('F13 ACCEPT REAL UI: confirmed service expense invoice=250; supplier debt and one purchase movement=250; zero product, batch, and stock effects');
  });
});
