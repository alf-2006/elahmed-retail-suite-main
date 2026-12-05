import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutSidebar from '@/components/pos/CheckoutSidebar';
import type { CartLine, Product, Sale } from '@/domain/types';
import { withUncontendedCheckoutLock } from '../checkoutLockFixture';

withUncontendedCheckoutLock();

const doubles = vi.hoisted(() => ({
  processSale: vi.fn(),
  saveSale: vi.fn(),
  saveMovements: vi.fn(),
  saveAuditEntries: vi.fn(),
  getAllInventoryProducts: vi.fn(),
  incrementProductQuantity: vi.fn(),
  recordSalePayment: vi.fn(),
  printInvoice: vi.fn(),
}));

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
  processSale: doubles.processSale,
}));
vi.mock('@/repositories/saleRepository', () => ({
  saveSale: doubles.saveSale,
}));
vi.mock('@/repositories/stockRepository', () => ({
  saveMovements: doubles.saveMovements,
}));
vi.mock('@/repositories/auditRepository', () => ({
  saveAuditEntries: doubles.saveAuditEntries,
}));
vi.mock('@/repositories/productRepository', () => ({
  getAllInventoryProducts: doubles.getAllInventoryProducts,
  incrementProductQuantity: doubles.incrementProductQuantity,
}));
vi.mock('@/data/walletsData', () => ({
  recordSalePayment: doubles.recordSalePayment,
}));
vi.mock('@/services/invoicePrinter', () => ({
  printInvoice: doubles.printInvoice,
}));
vi.mock('@/data/blacklistData', () => ({
  findBlacklistedProduct: () => undefined,
}));

const fakeProduct: Product = {
  id: 'prod-1',
  name: 'Test phone',
  model: 'Test phone',
  category: 'موبايلات',
  barcode: '180',
  source: 'mobile',
  quantity: 2,
  sellingPrice: 180,
  costPrice: 100,
  supplier: 'Test Supplier',
  minimumMarginPct: 10,
  condition: 'new',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
};

function makeSale(): Sale {
  return {
    id: 'sale-1',
    invoiceNumber: 'INV-F19-1',
    date: '2026-12-02T00:00:00.000Z',
    items: [],
    subtotal: 180,
    discount: 0,
    total: 180,
    totalCost: 100,
    grossProfit: 80,
    marginPct: 44.4,
    paymentMethod: 'cash',
    employee: 'Tester',
    voidedAt: null,
    voidReason: null,
    voidedBy: null,
  };
}

function renderSidebar(onClearCart = vi.fn()) {
  const cart: CartLine[] = [{ lineId: 'test-line', product: fakeProduct, qty: 1, lineDiscount: 0 }];
  return render(
    <CheckoutSidebar
      cart={cart}
      onUpdateQty={vi.fn()}
      onRemove={vi.fn()}
      onLineDiscount={vi.fn()}
      onClearCart={onClearCart}
      onHoldInvoice={vi.fn()}
      onShowHeld={vi.fn()}
      invoiceDiscount={0}
      maxInvoiceDiscount={0}
      onInvoiceDiscount={vi.fn()}
      subtotal={180}
      lineDiscountsTotal={0}
      grandTotal={180}
      heldInvoices={[]}
      onCheckoutReady={vi.fn()}
      selectedCustomer={{ id: '__cash__', name: 'عميل نقدي' }}
    />
  );
}

function openPayment() {
  fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
}

function tenderInput() {
  return screen.getByRole('spinbutton', { name: 'المبلغ المدفوع من العميل' });
}

function confirmButton() {
  return screen.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' });
}

beforeEach(() => {
  vi.clearAllMocks();
  doubles.getAllInventoryProducts.mockReturnValue([fakeProduct]);
  doubles.recordSalePayment.mockResolvedValue(undefined);
  doubles.processSale.mockImplementation((_cart, _discount, paymentMethod) => ({
    sale: { ...makeSale(), paymentMethod },
    stockMovements: [{ id: 'movement-1', productId: fakeProduct.id, quantityChange: -1 }],
    auditEntries: [],
  }));
});

describe('F19 cash tender UI regression', () => {
  it('rejects a 999999999999 tender on a 180 invoice for both click and Enter without any side effects or bogus change', async () => {
    const onClearCart = vi.fn();
    renderSidebar(onClearCart);
    openPayment();
    fireEvent.change(tenderInput(), { target: { value: '999999999999' } });

    expect(screen.getByRole('alert')).toHaveTextContent('الفكة أكبر');
    expect(screen.queryByText('الفكة / الباقي')).not.toBeInTheDocument();
    expect(confirmButton()).toBeDisabled();

    fireEvent.click(confirmButton());
    fireEvent.keyDown(window, { key: 'Enter' });

    await waitFor(() => {
      expect(doubles.processSale).not.toHaveBeenCalled();
      expect(doubles.saveSale).not.toHaveBeenCalled();
      expect(doubles.saveMovements).not.toHaveBeenCalled();
      expect(doubles.saveAuditEntries).not.toHaveBeenCalled();
      expect(doubles.incrementProductQuantity).not.toHaveBeenCalled();
      expect(doubles.recordSalePayment).not.toHaveBeenCalled();
      expect(doubles.printInvoice).not.toHaveBeenCalled();
      expect(onClearCart).not.toHaveBeenCalled();
    });
    expect(screen.getByRole('heading', { name: 'إتمام الدفع' })).toBeInTheDocument();
  });

  it.each(['0', '-1'])('keeps %s tender disabled and does not start a sale', (value) => {
    renderSidebar();
    openPayment();
    fireEvent.change(tenderInput(), { target: { value } });

    expect(confirmButton()).toBeDisabled();
    expect(screen.queryByText('الفكة / الباقي')).not.toBeInTheDocument();
    fireEvent.click(confirmButton());
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(doubles.processSale).not.toHaveBeenCalled();
  });

  it('records ordinary 200 cash once and shows exactly 20 change once', async () => {
    renderSidebar();
    openPayment();
    fireEvent.change(tenderInput(), { target: { value: '200' } });

    expect(screen.getByText('الفكة / الباقي')).toBeInTheDocument();
    expect(screen.getByText(/٢٠٫٠٠/)).toBeInTheDocument();
    fireEvent.click(confirmButton());

    await waitFor(() => expect(screen.getByText('تمت العملية!')).toBeInTheDocument());
    expect(doubles.processSale).toHaveBeenCalledTimes(1);
    expect(doubles.saveSale).toHaveBeenCalledTimes(1);
    expect(doubles.incrementProductQuantity).toHaveBeenCalledTimes(1);
    expect(doubles.recordSalePayment).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText('الفكة')).toHaveLength(1);
    expect(screen.getByText(/٢٠ ج\.م/)).toBeInTheDocument();
  });

  it('keeps card payment available without a cash tender or change', async () => {
    renderSidebar();
    openPayment();
    fireEvent.click(screen.getByRole('button', { name: 'طريقة الدفع: بطاقة' }));

    expect(screen.queryByRole('spinbutton', { name: 'المبلغ المدفوع من العميل' })).not.toBeInTheDocument();
    fireEvent.click(confirmButton());
    await waitFor(() => expect(screen.getByText('تمت العملية!')).toBeInTheDocument());

    expect(doubles.processSale).toHaveBeenCalledWith(expect.anything(), 0, 'card', 'user-1', 'Tester', undefined, 'عميل نقدي', true);
    expect(doubles.recordSalePayment).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('الفكة')).not.toBeInTheDocument();
  });

  it('keeps mixed payment available and forwards its cash portion', async () => {
    renderSidebar();
    openPayment();
    fireEvent.click(screen.getByRole('button', { name: 'طريقة الدفع: مختلط' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'الجزء النقدي من المبلغ' }), { target: { value: '60' } });
    fireEvent.click(confirmButton());

    await waitFor(() => expect(screen.getByText('تمت العملية!')).toBeInTheDocument());
    expect(doubles.processSale).toHaveBeenCalledWith(expect.anything(), 0, 'split', 'user-1', 'Tester', undefined, 'عميل نقدي', true);
    expect(doubles.recordSalePayment).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('الفكة')).not.toBeInTheDocument();
  });
});
