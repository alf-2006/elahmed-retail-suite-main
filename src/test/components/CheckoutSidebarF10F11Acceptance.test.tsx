import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutSidebar from '@/components/pos/CheckoutSidebar';
import type { CartLine, Product, Sale } from '@/domain/types';
import { withUncontendedCheckoutLock } from '../checkoutLockFixture';

withUncontendedCheckoutLock();

const effects = vi.hoisted(() => ({
  processSale: vi.fn(),
  saveSale: vi.fn(),
  saveMovements: vi.fn(),
  saveAuditEntries: vi.fn(),
  getAllInventoryProducts: vi.fn(),
  incrementProductQuantity: vi.fn(),
  recordSalePayment: vi.fn(),
  printInvoice: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'cashier-1', fullName: 'Cashier UI' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: effects.toast }) }));
vi.mock('@/components/confirm/confirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn().mockResolvedValue(true) }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/services/saleService', () => ({ isStockBlockEnabled: () => true, processSale: effects.processSale }));
vi.mock('@/repositories/saleRepository', () => ({ saveSale: effects.saveSale }));
vi.mock('@/repositories/stockRepository', () => ({ saveMovements: effects.saveMovements }));
vi.mock('@/repositories/auditRepository', () => ({ saveAuditEntries: effects.saveAuditEntries }));
vi.mock('@/repositories/productRepository', () => ({ getAllInventoryProducts: effects.getAllInventoryProducts, incrementProductQuantity: effects.incrementProductQuantity }));
vi.mock('@/data/walletsData', () => ({ recordSalePayment: effects.recordSalePayment }));
vi.mock('@/services/invoicePrinter', () => ({ printInvoice: effects.printInvoice }));
vi.mock('@/data/blacklistData', () => ({ findBlacklistedProduct: () => undefined }));

const product: Product = {
  id: 'f10-product', name: 'قبول F10', model: 'F10', category: 'موبايلات', barcode: 'F10', source: 'mobile',
  quantity: 2, sellingPrice: 180, costPrice: 100, supplier: 'QA', minimumMarginPct: 10,
  condition: 'new', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', deletedAt: null,
};

const sale = (): Sale => ({
  id: 'sale-f10', invoiceNumber: 'ACC-F10-001', date: '2026-12-06T00:00:00.000Z', items: [],
  subtotal: 180, discount: 0, total: 180, totalCost: 100, grossProfit: 80, marginPct: 44.44,
  paymentMethod: 'cash', employee: 'Cashier UI', voidedAt: null, voidReason: null, voidedBy: null,
});

function renderSidebar() {
  const cart: CartLine[] = [{ lineId: 'f10-line', product, qty: 1, lineDiscount: 0 }];
  return render(<CheckoutSidebar
    cart={cart} onUpdateQty={vi.fn()} onRemove={vi.fn()} onLineDiscount={vi.fn()} onClearCart={vi.fn()}
    onHoldInvoice={vi.fn()} onShowHeld={vi.fn()} invoiceDiscount={0} maxInvoiceDiscount={0}
    onInvoiceDiscount={vi.fn()} subtotal={180} lineDiscountsTotal={0} grandTotal={180} heldInvoices={[]}
    onCheckoutReady={vi.fn()} selectedCustomer={{ id: '__cash__', name: 'عميل نقدي' }}
  />);
}

beforeEach(() => {
  vi.clearAllMocks();
  effects.getAllInventoryProducts.mockReturnValue([product]);
  effects.recordSalePayment.mockResolvedValue(undefined);
  effects.processSale.mockImplementation((_cart, _discount, paymentMethod) => ({
    sale: { ...sale(), paymentMethod }, stockMovements: [{ id: 'movement-f10', productId: product.id, quantityChange: -1 }], auditEntries: [],
  }));
});

describe('F-10/F-11 independent POS UI acceptance', () => {
  it('shows the explicit remaining-to-pay shape and blocks an underpayment without a sale', () => {
    renderSidebar();
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'المبلغ المدفوع من العميل' }), { target: { value: '100' } });

    expect(screen.getByText('متبقي للدفع')).toBeInTheDocument();
    expect(screen.getByText(/ناقص ٨٠٫٠٠ ج\.م/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' })).toBeDisabled();
    expect(effects.processSale).not.toHaveBeenCalled();
  });

  it('keeps the success message visible after the sale and a failed print attempt', async () => {
    effects.printInvoice.mockImplementation(() => { throw new Error('printer unavailable'); });
    renderSidebar();
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'المبلغ المدفوع من العميل' }), { target: { value: '180' } });
    fireEvent.click(screen.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }));

    await waitFor(() => expect(screen.getByRole('region', { name: 'تمت العملية بنجاح' })).toBeInTheDocument());
    expect(screen.getByText('تمت العملية!')).toBeInTheDocument();
    expect(screen.getByText(/الفاتورة محفوظة/)).toBeInTheDocument();
    expect(effects.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'تم البيع مع ملاحظة' }));
    expect(screen.getByRole('region', { name: 'تمت العملية بنجاح' })).toBeInTheDocument();
  });
});
