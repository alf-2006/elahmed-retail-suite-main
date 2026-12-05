import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutSidebar from '@/components/pos/CheckoutSidebar';
import type { CartLine, Product } from '@/domain/types';

// The sale completion path touches a lot of persistence layers; this test only
// cares about the order of three events: sale persisted → cart cleared → print.
const order: string[] = [];
const printedSales: unknown[] = [];
const failures = vi.hoisted(() => ({ save: false as boolean | 'uncertain', print: false, toast: vi.fn() }));

const fakeProduct: Product = {
  id: 'prod-1',
  name: 'iPhone 15 Pro Max',
  model: 'iPhone 15 Pro Max',
  category: 'موبايلات',
  barcode: '111',
  source: 'mobile',
  quantity: 2,
  sellingPrice: 42000,
  costPrice: 30000,
  supplier: 'Test Supplier',
  minimumMarginPct: 10,
  condition: 'new',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
};

const fakeSale = {
  id: 'sale-1',
  invoiceNumber: 'SAL-TEST-1',
  date: '2026-11-28T20:00:00.000Z',
  items: [],
  subtotal: 42000,
  discount: 0,
  total: 42000,
  totalCost: 30000,
  grossProfit: 12000,
  marginPct: 28.57,
  paymentMethod: 'cash' as const,
  employee: 'tester',
  voidedAt: null,
  voidReason: null,
  voidedBy: null,
};

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1', fullName: 'Tester' } }),
}));
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: failures.toast }),
}));
vi.mock('@/components/confirm/confirmContext', () => ({
  useConfirm: () => ({ confirm: vi.fn().mockResolvedValue(true) }),
}));
vi.mock('@/lib/browserLock', () => ({
  POS_CHECKOUT_LOCK: 'test:checkout',
  withBrowserLock: async (_name: string, fn: () => Promise<unknown>) => fn(),
}));
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
}));
vi.mock('@/services/saleService', () => ({
  isStockBlockEnabled: () => true,
  processSale: () => ({
    sale: fakeSale,
    stockMovements: [{ id: 'mv-1', productId: 'prod-1', quantityChange: -1 }],
    auditEntries: [],
  }),
}));
vi.mock('@/repositories/saleRepository', () => ({
  saveSale: () => {
    if (failures.save === 'uncertain') {
      order.push('unconfirmedWrite');
      throw new Error('تعذر تأكيد حفظ الفاتورة — راجع سجل المبيعات قبل إعادة المحاولة.');
    }
    if (failures.save) throw new Error('مساحة التخزين ممتلئة — لم يتم حفظ البيانات (gx_sales_v2).');
    order.push('saveSale');
  },
  invalidateSaleCache: vi.fn(),
}));
vi.mock('@/repositories/stockRepository', () => ({
  saveMovements: () => undefined,
  invalidateStockMovementCache: vi.fn(),
}));
vi.mock('@/repositories/auditRepository', () => ({
  saveAuditEntries: () => undefined,
  invalidateAuditCache: vi.fn(),
}));
vi.mock('@/data/batchesData', () => ({
  invalidateBatchesCache: vi.fn(),
}));
vi.mock('@/repositories/productRepository', () => ({
  getAllInventoryProducts: () => [fakeProduct],
  incrementProductQuantity: () => undefined,
}));
vi.mock('@/data/walletsData', () => ({
  recordSalePayment: async () => undefined,
}));
vi.mock('@/services/invoicePrinter', () => ({
  printInvoice: (sale: unknown) => {
    if (failures.print) throw new Error('تعذر فتح نافذة الطباعة');
    printedSales.push(sale);
    order.push('print');
  },
}));

function renderSidebar(onClearCart: () => void, onModeChange?: (mode: 'cart' | 'payment' | 'success') => void) {
  const cart: CartLine[] = [{ lineId: 'test-line', product: fakeProduct, qty: 1, lineDiscount: 0 }];
  return render(
    <CheckoutSidebar
      cart={cart}
      onUpdateQty={vi.fn()}
      onRemove={vi.fn()}
      onLineDiscount={vi.fn()}
      onClearCart={() => {
        order.push('clearCart');
        onClearCart();
      }}
      onHoldInvoice={vi.fn()}
      onShowHeld={vi.fn()}
      invoiceDiscount={0}
      maxInvoiceDiscount={0}
      onInvoiceDiscount={vi.fn()}
      subtotal={42000}
      lineDiscountsTotal={0}
      grandTotal={42000}
      heldInvoices={[]}
      onCheckoutReady={vi.fn()}
      selectedCustomer={{ id: '__cash__', name: 'عميل نقدي' }}
      onModeChange={onModeChange}
    />
  );
}

describe('CheckoutSidebar — cart lifecycle after a successful sale', () => {
  beforeEach(() => {
    order.length = 0;
    printedSales.length = 0;
    failures.save = false;
    failures.print = false;
    failures.toast.mockClear();
  });

  it('empties the cart as soon as the sale is saved, before printing', async () => {
    renderSidebar(vi.fn());

    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));

    await waitFor(() => {
      expect(order).toContain('clearCart');
    });

    await waitFor(() => {
      expect(order).toEqual(['saveSale', 'clearCart', 'print']);
    });
  });

  it('persists only one sale for rapid click and Enter confirmations in the same task', async () => {
    renderSidebar(vi.fn());
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    const confirm = await screen.findByRole('button', { name: /تأكيد الدفع/ });
    act(() => {
      confirm.click();
      confirm.click();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });
    await waitFor(() => expect(order).toContain('print'));
    expect(order.filter((event) => event === 'saveSale')).toHaveLength(1);
    expect(order.filter((event) => event === 'clearCart')).toHaveLength(1);
  });

  it('offers receipt inspection, not retry or new sale, after an uncertain write', async () => {
    const clear = vi.fn();
    const modes: string[] = [];
    renderSidebar(clear, mode => modes.push(mode));
    failures.save = 'uncertain';
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('قد تكون الفاتورة محفوظة'));
    expect(screen.getByRole('alert')).toHaveTextContent(fakeSale.invoiceNumber);
    expect(screen.getByRole('alert')).toHaveTextContent(fakeSale.id);
    expect(screen.getByRole('button', { name: /فحص الفاتورة في سجل المبيعات/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /إتمام البيع|تأكيد الدفع|بدء بيع جديد/ })).toBeNull();
    expect(screen.queryByText('تمت العملية!')).toBeNull();
    expect(clear).not.toHaveBeenCalled();
    expect(printedSales).toEqual([]);
    expect(failures.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'تعذر تأكيد حفظ البيع', description: expect.stringContaining('لا تعِد البيع أو الدفع قبل التحقق'),
    }));
    expect(JSON.stringify(failures.toast.mock.calls)).not.toContain('لم تُسجل');
    fireEvent.keyDown(window, { key: 'F9' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(order).toEqual(['unconfirmedWrite']);
    expect(modes.at(-1)).toBe('payment');
  });

  it('keeps the cart on save failure, explains recovery in Arabic and unlocks retry', async () => {
    const clear = vi.fn();
    renderSidebar(clear);
    failures.save = true;
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));
    await waitFor(() => expect(failures.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'تعذر حفظ البيع', description: expect.stringContaining('لا تمسح بيانات المتصفح'),
    })));
    expect(clear).not.toHaveBeenCalled();
    expect(order).toEqual([]);
    failures.save = false;
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));
    await waitFor(() => expect(order).toContain('print'));
    expect(order.filter((event) => event === 'saveSale')).toHaveLength(1);
  });

  it('keeps the saved sale available after print failure and reprints without saving again', async () => {
    renderSidebar(vi.fn());
    failures.print = true;
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));
    await waitFor(() => expect(failures.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'تم البيع مع ملاحظة' })));
    expect(screen.getByText(/إلغاء الطباعة لا يلغي البيع/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /إعادة طباعة الفاتورة/ }));
    expect(failures.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'تعذرت إعادة طباعة الفاتورة' }));
    failures.print = false;
    fireEvent.click(screen.getByRole('button', { name: /إعادة طباعة الفاتورة/ }));
    expect(printedSales).toEqual([fakeSale]);
    expect(order.filter((event) => event === 'saveSale')).toHaveLength(1);
  });

  it('never offers another confirmation if UI draft cleanup throws after a committed sale', async () => {
    renderSidebar(() => { throw new Error('synthetic UI cleanup failure'); });
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));
    await waitFor(() => expect(screen.getByText('تمت العملية!')).toBeTruthy());
    expect(order.filter(item => item === 'saveSale')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /تأكيد الدفع/ })).toBeNull();
  });

  it('shows the success panel after the cart is already empty', async () => {
    renderSidebar(vi.fn());

    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));

    await waitFor(() => {
      expect(screen.getByText('تمت العملية!')).toBeTruthy();
    });
    expect(order).toContain('clearCart');
  });

  it('reprints the saved sale through the real invoice print handler', async () => {
    renderSidebar(vi.fn());

    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));

    await waitFor(() => expect(screen.getByRole('button', { name: /إعادة طباعة الفاتورة/ })).toBeTruthy());
    await waitFor(() => expect(order.filter((event) => event === 'print')).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: /إعادة طباعة الفاتورة/ }));

    expect(order.filter((event) => event === 'saveSale')).toHaveLength(1);
    expect(order.filter((event) => event === 'print')).toHaveLength(2);
    expect(printedSales).toEqual([fakeSale, fakeSale]);
  });

  it('keeps the success state until the cashier explicitly starts a new sale', async () => {
    renderSidebar(vi.fn());

    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));

    await waitFor(() => expect(screen.getByText('تمت العملية!')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'بدء بيع جديد' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'بدء بيع جديد' }));

    expect(screen.queryByText('تمت العملية!')).toBeNull();
    expect(screen.getByRole('button', { name: /إتمام البيع/ })).toBeTruthy();
    expect(order.filter((event) => event === 'saveSale')).toHaveLength(1);
  });
});

describe('CheckoutSidebar — payment lockout', () => {
  it('tells the page when the payment screen opens so the product grid can lock', async () => {
    const modes: string[] = [];
    renderSidebar(vi.fn(), (mode) => modes.push(mode));
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    await waitFor(() => expect(modes).toContain('payment'));
  });
});
