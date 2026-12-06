import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutSidebar from '@/components/pos/CheckoutSidebar';
import { saveProduct, getProductById } from '@/repositories/productRepository';
import { getAllSales } from '@/repositories/saleRepository';
import { getAllMovements } from '@/repositories/stockRepository';
import { getWallets, getTransactions } from '@/data/walletsData';
import { saveBatches, getBatches } from '@/data/batchesData';
import type { Product } from '@/domain/types';
import { storedInvoiceSequence } from '@/lib/invoiceNumbering';
import { withUncontendedCheckoutLock } from '../checkoutLockFixture';
import { seedOrdinaryTrial } from '@/test/licenseFixture';

withUncontendedCheckoutLock();

const effects = vi.hoisted(() => ({ toast: vi.fn(), print: vi.fn() }));
// Mock only session/UI services and printing, NOT sale/FIFO/persistence/payment.
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'local-test', fullName: 'Test' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: effects.toast }) }));
vi.mock('@/components/confirm/confirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn().mockResolvedValue(true) }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/services/invoicePrinter', () => ({ printInvoice: effects.print }));

const product: Product = {
  id: 'test-ui-real-stock', name: 'Local test product', model: 'X', barcode: 'LOCAL-ONLY',
  source: 'legacy', category: 'mobiles', supplier: 'Test', costPrice: 1000,
  sellingPrice: 12490, quantity: 8, minimumMarginPct: 0,
  createdAt: '2026-12-02', updatedAt: '2026-12-02', deletedAt: null,
};
function snapshot() {
  return Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => {
    const key = localStorage.key(i)!;
    return [key, localStorage.getItem(key)];
  }));
}
function renderCheckout(secondQty: number) {
  const clear = vi.fn();
  const total = (5 + secondQty) * product.sellingPrice;
  render(<CheckoutSidebar
    cart={[5, secondQty].map((qty, index) => ({ lineId: `test-line-${index}`, product: { ...product, quantity: 99 }, qty, lineDiscount: 0 }))}
    onUpdateQty={vi.fn()} onRemove={vi.fn()} onLineDiscount={vi.fn()}
    onClearCart={clear} onHoldInvoice={vi.fn()} onShowHeld={vi.fn()}
    invoiceDiscount={0} maxInvoiceDiscount={0} onInvoiceDiscount={vi.fn()}
    subtotal={total} lineDiscountsTotal={0} grandTotal={total} heldInvoices={[]}
    onCheckoutReady={vi.fn()} selectedCustomer={{ id: '__cash__', name: 'عميل نقدي' }}
  />);
  return clear;
}
beforeEach(async () => {
  localStorage.clear();
  seedOrdinaryTrial();
  vi.clearAllMocks();
  saveProduct(product);
  saveBatches([]);
  localStorage.setItem('gx_invoice_counter_sales', '73');
  await getWallets();
});
afterEach(cleanup);

describe('ordinary local POS payment scenario — real service and repositories', () => {
  it('keeps the order, invoice counter, stock and drawer unchanged if checkout cannot obtain a browser lock', async () => {
    Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
    const clear = renderCheckout(3);
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    const confirm = await screen.findByRole('button', { name: /تأكيد الدفع/ });
    const before = snapshot();
    fireEvent.click(confirm);
    await waitFor(() => expect(effects.toast).toHaveBeenCalledWith(expect.objectContaining({
      description: expect.stringContaining('لا يمكن تأمين عملية البيع'),
    })));
    expect(snapshot()).toEqual(before);
    expect(clear).not.toHaveBeenCalled();
    expect(effects.print).not.toHaveBeenCalled();
    expect(getAllSales()).toHaveLength(0);
    expect(await getTransactions()).toHaveLength(0);
  });

  it('refreshes stale stock and rejects 5+4 before invoice, movement, drawer or print effects', async () => {
    const clear = renderCheckout(4);
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    const confirm = await screen.findByRole('button', { name: /تأكيد الدفع/ });
    const before = snapshot();
    fireEvent.click(confirm);
    await waitFor(() => expect(effects.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'حدث خطأ', description: expect.stringMatching(/المتاح: 8، المطلوب: 9/),
    })));
    expect(snapshot()).toEqual(before);
    expect(clear).not.toHaveBeenCalled();
    expect(effects.print).not.toHaveBeenCalled();
    expect(getProductById(product.id)?.quantity).toBe(8);
    expect(getAllSales()).toHaveLength(0);
    expect(getAllMovements()).toHaveLength(0);
    expect(await getTransactions()).toHaveLength(0);
    expect((await getWallets())[0].balance).toBe(0);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('73');
    console.log('REAL POS REJECT: stale cart=99 refreshed to stock=8; 5+4 rejected; all local storage unchanged; no drawer/invoice/movement/print; counter=73');
  });

  it('confirms 5+3 exactly once, empties inventory and records the actual ordinary cash payment', async () => {
    const clear = renderCheckout(3);
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));
    await waitFor(() => expect(effects.print).toHaveBeenCalledTimes(1));
    expect(clear).toHaveBeenCalledTimes(1);
    expect(screen.getByText('تمت العملية!')).toBeTruthy();
    expect(getAllSales()).toHaveLength(1);
    expect(getAllSales()[0].employee).toBe('Test');
    expect(getAllSales()[0].total).toBe(99920);
    expect(getAllMovements()).toHaveLength(2);
    expect(getAllMovements().reduce((sum, m) => sum + m.quantityChange, 0)).toBe(-8);
    expect(getProductById(product.id)?.quantity).toBe(0);
    expect(getBatches()).toHaveLength(0);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('74');
    expect(await getTransactions()).toHaveLength(1);
    expect((await getWallets())[0].balance).toBe(99920);
    console.log('REAL POS ACCEPT: 5+3=8, stock=0, counter=74, invoice=1, movements=-8, drawer=99920, clear/print exactly once');
  });

  it('shows a visible quota error, rolls back every sale side effect, then succeeds after storage is released', async () => {
    const clear = renderCheckout(3);
    const storage = window.localStorage;
    const originalSetItem = storage.setItem;
    let quotaBlocked = true;
    const setItem = vi.spyOn(storage, 'setItem').mockImplementation(function (key, value) {
      if (quotaBlocked && key === 'gx_stock_movements_v2') {
        throw new DOMException('quota exhausted', 'QuotaExceededError');
      }
      return originalSetItem.call(storage, key, value);
    });

    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));

    await waitFor(() => expect(effects.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'تعذر حفظ البيع',
      description: expect.stringContaining('لم تُسجل فاتورة بيع'),
    })));
    expect(effects.toast).toHaveBeenCalledWith(expect.objectContaining({
      description: expect.stringContaining('مساحة هذا المتصفح ممتلئة'),
    }));
    expect(clear).not.toHaveBeenCalled();
    expect(effects.print).not.toHaveBeenCalled();
    expect(getAllSales()).toHaveLength(0);
    expect(getAllMovements()).toHaveLength(0);
    expect(getProductById(product.id)?.quantity).toBe(8);
    expect(await getTransactions()).toHaveLength(0);
    expect((await getWallets())[0].balance).toBe(0);
    // The counter is intentionally monotonic: reserving a number is not a
    // durable invoice, and avoiding reuse is safer than recycling it after a
    // failed write.
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('74');
    expect(localStorage.getItem('gx_sale_recovery_v1')).toBeNull();

    quotaBlocked = false;
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));
    await waitFor(() => expect(screen.getByText('تمت العملية!')).toBeInTheDocument());

    expect(clear).toHaveBeenCalledTimes(1);
    expect(effects.print).toHaveBeenCalledTimes(1);
    expect(getAllSales()).toHaveLength(1);
    expect(getAllMovements()).toHaveLength(2);
    expect(getProductById(product.id)?.quantity).toBe(0);
    expect(await getTransactions()).toHaveLength(1);
    expect((await getWallets())[0].balance).toBe(99920);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('75');
    setItem.mockRestore();
    console.log('F20 REAL POS ACCEPT: quota failure visible; no bogus invoice/movement/stock/drawer change; retry after release committed exactly once');
  });

  it('fails visibly when the invoice counter itself is full, then reloads storage and retries with a unique number', async () => {
    const clear = renderCheckout(3);
    const storage = window.localStorage;
    const originalSetItem = storage.setItem;
    let quotaBlocked = true;
    const setItem = vi.spyOn(storage, 'setItem').mockImplementation(function (key, value) {
      if (quotaBlocked && key === 'gx_invoice_counter_sales') {
        throw new DOMException('quota exhausted', 'QuotaExceededError');
      }
      return originalSetItem.call(storage, key, value);
    });

    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));

    await waitFor(() => expect(effects.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'تعذر حفظ البيع',
      description: expect.stringContaining('عداد الفاتورة'),
    })));
    expect(clear).not.toHaveBeenCalled();
    expect(effects.print).not.toHaveBeenCalled();
    expect(getAllSales()).toHaveLength(0);
    expect(getAllMovements()).toHaveLength(0);
    expect(getProductById(product.id)?.quantity).toBe(8);
    expect(await getTransactions()).toHaveLength(0);
    expect((await getWallets())[0].balance).toBe(0);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('73');

    // Simulate a fresh UI read after reload: no in-memory reservation is used,
    // and the persisted high-water mark remains 73.
    cleanup();
    expect(storedInvoiceSequence('sales')).toBe(73);

    quotaBlocked = false;
    const retryClear = renderCheckout(3);
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));
    await waitFor(() => expect(screen.getByText('تمت العملية!')).toBeInTheDocument());

    expect(retryClear).toHaveBeenCalledTimes(1);
    expect(getAllSales()).toHaveLength(1);
    expect(getAllSales()[0].invoiceNumber).toBe('ACC-000074');
    expect(new Set(getAllSales().map((sale) => sale.invoiceNumber)).size).toBe(1);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('74');
    setItem.mockRestore();
    console.log('COUNTER QUOTA ACCEPT: visible failure with no sale effects; fresh storage read retained 73; retry committed unique ACC-000074');
  });
});
