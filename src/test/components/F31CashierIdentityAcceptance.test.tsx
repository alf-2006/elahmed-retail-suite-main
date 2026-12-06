import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutSidebar from '@/components/pos/CheckoutSidebar';
import { saveProduct, getProductById } from '@/repositories/productRepository';
import { getAllSales } from '@/repositories/saleRepository';
import { getWallets } from '@/data/walletsData';
import { buildInvoiceHtml } from '@/services/invoicePrinter';
import type { Product } from '@/domain/types';
import { withUncontendedCheckoutLock } from '../checkoutLockFixture';
import { seedOrdinaryTrial } from '@/test/licenseFixture';

withUncontendedCheckoutLock();
const effects = vi.hoisted(() => ({ toast: vi.fn(), print: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-f31', fullName: 'كاشير F31 الحقيقي' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: effects.toast }) }));
vi.mock('@/components/confirm/confirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn().mockResolvedValue(true) }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/services/invoicePrinter', async () => {
  const actual = await vi.importActual<typeof import('@/services/invoicePrinter')>('@/services/invoicePrinter');
  return { ...actual, printInvoice: effects.print };
});

const product: Product = {
  id: 'f31-ui-product', name: 'F31 UI product', model: 'X', barcode: 'F31-UI', category: 'accessories', source: 'mobile_acc', supplier: 'Test',
  costPrice: 100, sellingPrice: 180, quantity: 2, minimumMarginPct: 0, createdAt: '2026-12-06', updatedAt: '2026-12-06', deletedAt: null,
};

beforeEach(async () => {
  localStorage.clear();
  seedOrdinaryTrial();
  vi.clearAllMocks();
  saveProduct(product);
  localStorage.setItem('gx_invoice_counter_sales', '31');
  await getWallets();
});

afterEach(cleanup);

describe('F-31 real Web/local cashier identity acceptance', () => {
  it('keeps the authenticated cashier in the committed sale and receipt output', async () => {
    const clear = vi.fn();
    render(<CheckoutSidebar
      cart={[{ lineId: 'f31-line', product: { ...product, quantity: 2 }, qty: 1, lineDiscount: 0 }]}
      onUpdateQty={vi.fn()} onRemove={vi.fn()} onLineDiscount={vi.fn()} onClearCart={clear}
      onHoldInvoice={vi.fn()} onShowHeld={vi.fn()} invoiceDiscount={0} maxInvoiceDiscount={0}
      onInvoiceDiscount={vi.fn()} subtotal={180} lineDiscountsTotal={0} grandTotal={180}
      heldInvoices={[]} onCheckoutReady={vi.fn()} selectedCustomer={{ id: '__cash__', name: 'عميل نقدي' }}
    />);

    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'المبلغ المدفوع من العميل' }), { target: { value: '180' } });
    fireEvent.click(screen.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }));

    await waitFor(() => expect(effects.print).toHaveBeenCalledTimes(1));
    const sales = getAllSales();
    expect(sales).toHaveLength(1);
    expect(sales[0].employee).toBe('كاشير F31 الحقيقي');
    expect(getProductById(product.id)?.quantity).toBe(1);
    expect(clear).toHaveBeenCalledTimes(1);

    const receiptHtml = buildInvoiceHtml(sales[0]);
    expect(receiptHtml).toContain('<strong>الكاشير:</strong> كاشير F31 الحقيقي');
    console.log('F31 REAL UI: authenticated cashier persisted in sale.employee and appeared in receipt HTML');
  });
});
