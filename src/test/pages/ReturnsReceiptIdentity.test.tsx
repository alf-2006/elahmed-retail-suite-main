import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ReturnsPage from '@/pages/ReturnsPage';
import { STORAGE_KEYS } from '@/config';
import { setStorageItem } from '@/lib/localStorageHelper';
import type { Sale } from '@/domain/types';

const mocks = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'f07-owner' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/components/confirm/confirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn() }) }));

const makeSale = (id: string, invoiceNumber: string, name: string): Sale => ({
  id, invoiceNumber, date: '2026-12-02T10:00:00.000Z',
  items: [{ productId: id, name, qty: 1, price: 100, cost: 60, lineDiscount: 0 }],
  subtotal: 100, discount: 0, total: 100, totalCost: 60, grossProfit: 40, marginPct: 40,
  paymentMethod: 'cash', employee: 'F07', status: 'active',
  voidedAt: null, voidReason: null, voidedBy: null,
});
const older = makeSale('f07-older', 'ACC-000001', 'Older selected item');
const newer = makeSale('f07-newer', 'ACC-000001', 'Newer other item');
const ambiguity = 'رقم الفاتورة مكرر؛ افتح الفاتورة المحددة من سجل المبيعات أو ابحث بمعرّف البيع.';
const renderPage = (url = '/returns') => render(<MemoryRouter initialEntries={[url]}><ReturnsPage /></MemoryRouter>);
const search = (query: string) => {
  fireEvent.change(screen.getByPlaceholderText('أدخل رقم الفاتورة...'), { target: { value: query } });
  fireEvent.click(screen.getByRole('button', { name: 'بحث' }));
};

beforeEach(() => {
  cleanup();
  localStorage.clear();
  Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
  setStorageItem(STORAGE_KEYS.SALES, [newer, older]);
});

describe('F07 receipt identity in ReturnsPage', () => {
  it('rejects a legacy duplicate number instead of choosing the first receipt', () => {
    renderPage();
    search('acc-000001');
    expect(screen.getByText(ambiguity)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'إرجاع كامل للفاتورة' })).not.toBeInTheDocument();
    expect(screen.queryByText('Newer other item')).not.toBeInTheDocument();
  });
  it('uses explicit saleId even when the legacy invoice query is ambiguous', async () => {
    renderPage('/returns?invoice=ACC-000001&saleId=f07-older');
    expect(await screen.findByText('Older selected item')).toBeInTheDocument();
    expect(screen.queryByText('Newer other item')).not.toBeInTheDocument();
  });
  it('does not fall back to another receipt when an explicit ID is missing', async () => {
    renderPage('/returns?invoice=ACC-000001&saleId=missing-sale');
    expect(await screen.findByText('لم يتم العثور على فاتورة بهذا الرقم')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'إرجاع كامل للفاتورة' })).not.toBeInTheDocument();
  });
  it('continues to accept a unique legacy invoice number and a typed sale ID', () => {
    setStorageItem(STORAGE_KEYS.SALES, [older, makeSale('unique', 'ACC-000002', 'Unique item')]);
    renderPage();
    search('  acc-000002  ');
    expect(screen.getByText('Unique item')).toBeInTheDocument();
    search('f07-older');
    expect(screen.getByText('Older selected item')).toBeInTheDocument();
    expect(screen.queryByText('Unique item')).not.toBeInTheDocument();
  });
});
