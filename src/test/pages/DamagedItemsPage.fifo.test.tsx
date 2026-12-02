import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS as K } from '@/config';
import { getDamagedItems } from '@/data/damagedData';
import { invalidateBatchesCache } from '@/data/batchesData';
import { invalidateCarsCache } from '@/data/carsData';
import { POS_CHECKOUT_LOCK } from '@/lib/browserLock';
import DamagedItemsPage from '@/pages/DamagedItemsPage';

const mocks = vi.hoisted(() => ({ toast: vi.fn(), request: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'operator', fullName: 'Synthetic operator' } }) }));
vi.mock('@/services/excelService', () => ({ exportToExcel: vi.fn(), DAMAGED_COLUMNS: [], prepareDamagedForExport: vi.fn() }));

const name = 'Synthetic paid computer';
const read = (key: string) => JSON.parse(localStorage.getItem(key) ?? '[]');
const stock = () => read(K.COMPUTERS)[0].quantity;
const remaining = () => read(K.BATCHES)[0].remainingQty;
function openLinked(quantity = 2) {
  fireEvent.click(screen.getByRole('button', { name: 'إضافة هالك' }));
  fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: 'p' } });
  fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: quantity } });
}

beforeEach(() => {
  delete window.electron;
  localStorage.clear();
  invalidateBatchesCache();
  invalidateCarsCache();
  mocks.toast.mockReset();
  mocks.request.mockReset();
  mocks.request.mockImplementation(async (_key, _options, callback) => callback({ name: POS_CHECKOUT_LOCK }));
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: mocks.request } });
  localStorage.setItem(K.COMPUTERS, JSON.stringify([{ id: 'p', name, quantity: 2, oldCostPrice: 25000, newCostPrice: 25000, salePrice: 30000 }]));
  localStorage.setItem(K.BATCHES, JSON.stringify([{ id: 'lot', productId: 'p', quantity: 2, remainingQty: 2, costPrice: 25000,
    salePrice: 30000, purchaseDate: '2026-01-01', createdAt: '2026-01-01', updatedAt: '2026-01-01' }]));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined }); });

describe('ordinary damaged-page stock/FIFO commands', () => {
  it('depletes the real linked 2 × 25,000 lot once, survives remount and restores exact lots on confirmed delete', async () => {
    const mounted = render(<DamagedItemsPage />);
    openLinked();
    fireEvent.click(screen.getByRole('button', { name: 'إضافة الهالك' }));
    await waitFor(() => expect(getDamagedItems()).toHaveLength(1));
    expect(mocks.request).toHaveBeenCalledWith(POS_CHECKOUT_LOCK, { mode: 'exclusive' }, expect.any(Function));
    expect(stock()).toBe(0);
    expect(remaining()).toBe(0);
    const doc = getDamagedItems()[0];
    expect(doc).toMatchObject({ productId: 'p', quantity: 2, totalLoss: 50000, stockEffect: {
      allocations: [{ batchId: 'lot', quantity: 2, costPrice: 25000 }], unbatchedQuantity: 0,
    } });
    expect(read(K.STOCK_MOVEMENTS)).toHaveLength(1);
    expect(read(K.STOCK_MOVEMENTS)[0]).toMatchObject({ referenceId: doc.id, quantityChange: -2, previousQuantity: 2, newQuantity: 0 });
    mounted.unmount();
    render(<DamagedItemsPage />);
    expect(screen.getByText(name)).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('حذف'));
    fireEvent.click(screen.getByRole('button', { name: 'نعم، احذف' }));
    await waitFor(() => expect(getDamagedItems()).toHaveLength(0));
    expect(stock()).toBe(2);
    expect(remaining()).toBe(2);
  });

  it('does not infer a stock link from a matching manually entered name', async () => {
    render(<DamagedItemsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'إضافة هالك' }));
    fireEvent.change(screen.getByPlaceholderText('اسم المنتج الهالك...'), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: 'إضافة الهالك' }));
    await waitFor(() => expect(getDamagedItems()).toHaveLength(1));
    expect(getDamagedItems()[0].productId).toBeUndefined();
    expect(stock()).toBe(2);
    expect(remaining()).toBe(2);
    expect(read(K.STOCK_MOVEMENTS)).toHaveLength(0);
  });

  it('supports edit down and explicit unlink without re-linking by name or double-adjusting stock', async () => {
    render(<DamagedItemsPage />);
    openLinked();
    fireEvent.click(screen.getByRole('button', { name: 'إضافة الهالك' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'إضافة الهالك' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByTitle('تعديل'));
    fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: 1 } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ التعديل' }));
    await waitFor(() => expect(stock()).toBe(1));
    expect(remaining()).toBe(1);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'حفظ التعديل' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByTitle('تعديل'));
    fireEvent.click(screen.getByRole('button', { name: 'فك الربط بالمخزون' }));
    fireEvent.click(screen.getByRole('button', { name: 'حفظ التعديل' }));
    await waitFor(() => expect(getDamagedItems()[0].productId).toBeUndefined());
    expect(stock()).toBe(2);
    expect(remaining()).toBe(2);
  });

  it('surfaces insufficient stock without adding a document, movement, or FIFO deduction', async () => {
    render(<DamagedItemsPage />);
    openLinked(3);
    fireEvent.click(screen.getByRole('button', { name: 'إضافة الهالك' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })));
    expect(getDamagedItems()).toHaveLength(0);
    expect(stock()).toBe(2);
    expect(remaining()).toBe(2);
    expect(read(K.STOCK_MOVEMENTS)).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'إضافة الهالك' })).toBeInTheDocument();
  });

  it('fails closed when browser locking is unavailable', async () => {
    Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
    render(<DamagedItemsPage />);
    openLinked();
    fireEvent.click(screen.getByRole('button', { name: 'إضافة الهالك' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })));
    expect(getDamagedItems()).toHaveLength(0);
    expect(stock()).toBe(2);
    expect(remaining()).toBe(2);
  });
});
