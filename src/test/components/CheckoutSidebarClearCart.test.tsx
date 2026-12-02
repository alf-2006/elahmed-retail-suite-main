import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutSidebar from '@/components/pos/CheckoutSidebar';
import type { CartItem, Product } from '@/domain/types';

// The sale completion path touches a lot of persistence layers; this test only
// cares about the order of three events: sale persisted → cart cleared → print.
const order: string[] = [];
const printedSales: unknown[] = [];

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
  useToast: () => ({ toast: vi.fn() }),
}));
vi.mock('@/components/confirm/confirmContext', () => ({
  useConfirm: () => ({ confirm: vi.fn().mockResolvedValue(true) }),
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
    order.push('saveSale');
  },
}));
vi.mock('@/repositories/stockRepository', () => ({
  saveMovements: () => undefined,
}));
vi.mock('@/repositories/auditRepository', () => ({
  saveAuditEntries: () => undefined,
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
    printedSales.push(sale);
    order.push('print');
  },
}));

function renderSidebar(onClearCart: () => void, onModeChange?: (mode: 'cart' | 'payment' | 'success') => void) {
  const cart: CartItem[] = [{ product: fakeProduct, qty: 1, lineDiscount: 0 }];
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
  });

  it('empties the cart as soon as the sale is saved, before printing', async () => {
    renderSidebar(vi.fn());

    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: /تأكيد الدفع/ }));

    await waitFor(() => {
      expect(order).toContain('clearCart');
    });

    expect(order).toEqual(['saveSale', 'clearCart', 'print']);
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
