import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutSidebar from '@/components/pos/CheckoutSidebar';
import { saveProduct, getProductById } from '@/repositories/productRepository';
import { getAllSales } from '@/repositories/saleRepository';
import { getAllMovements } from '@/repositories/stockRepository';
import { getTransactions, getWallets } from '@/data/walletsData';
import { getCustomerDebts } from '@/data/customerDebtData';
import { withUncontendedCheckoutLock } from '../checkoutLockFixture';
import { seedOrdinaryTrial } from '@/test/licenseFixture';
import type { Product } from '@/domain/types';

withUncontendedCheckoutLock();
const effects = vi.hoisted(() => ({ toast: vi.fn(), print: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', fullName: 'Cashier' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: effects.toast }) }));
vi.mock('@/components/confirm/confirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn().mockResolvedValue(true) }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/services/invoicePrinter', () => ({ printInvoice: effects.print }));

const product: Product = {
  id: 'f09-ui-product', name: 'F09 UI phone', model: 'X', barcode: 'F09-UI', category: 'mobiles', source: 'mobile', supplier: 'Test',
  costPrice: 1000, sellingPrice: 1500, quantity: 2, minimumMarginPct: 0, createdAt: '2026-12-05', updatedAt: '2026-12-05', deletedAt: null,
};

beforeEach(async () => {
  localStorage.clear();
  seedOrdinaryTrial();
  vi.clearAllMocks();
  saveProduct(product);
  localStorage.setItem('gx_invoice_counter_sales', '30');
  await getWallets();
});
afterEach(cleanup);

describe('F-09 real Web POS credit path', () => {
  it('records debt, decrements stock, keeps drawer unchanged, and survives a fresh read', async () => {
    const clear = vi.fn();
    render(<CheckoutSidebar
      cart={[{ lineId: 'f09-line', product: { ...product, quantity: 2 }, qty: 1, lineDiscount: 0 }]}
      onUpdateQty={vi.fn()} onRemove={vi.fn()} onLineDiscount={vi.fn()} onClearCart={clear}
      onHoldInvoice={vi.fn()} onShowHeld={vi.fn()} invoiceDiscount={0} maxInvoiceDiscount={0}
      onInvoiceDiscount={vi.fn()} subtotal={1500} lineDiscountsTotal={0} grandTotal={1500}
      heldInvoices={[]} onCheckoutReady={vi.fn()} selectedCustomer={{ id: 'cust-1', name: 'عميل اختبار' }}
    />);
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'طريقة الدفع: آجل / دين' }));
    fireEvent.click(screen.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }));

    await waitFor(() => expect(effects.print).toHaveBeenCalledTimes(1));
    expect(clear).toHaveBeenCalledTimes(1);
    expect(getAllSales()[0].paymentMethod).toBe('credit');
    expect(getAllSales()[0].customerId).toBe('cust-1');
    expect(getCustomerDebts()).toMatchObject([{ customerId: 'cust-1', originalAmount: 1500, remaining: 1500, status: 'open' }]);
    expect(getProductById(product.id)?.quantity).toBe(1);
    expect(getAllMovements()).toHaveLength(1);
    expect(await getTransactions()).toHaveLength(0);
    expect((await getWallets())[0].balance).toBe(0);
    expect(screen.getByText('آجل / دين عميل')).toBeTruthy();
  });

  it('does not complete credit sale for the cash customer', async () => {
    render(<CheckoutSidebar
      cart={[{ lineId: 'f09-line', product: { ...product, quantity: 2 }, qty: 1, lineDiscount: 0 }]}
      onUpdateQty={vi.fn()} onRemove={vi.fn()} onLineDiscount={vi.fn()} onClearCart={vi.fn()}
      onHoldInvoice={vi.fn()} onShowHeld={vi.fn()} invoiceDiscount={0} maxInvoiceDiscount={0}
      onInvoiceDiscount={vi.fn()} subtotal={1500} lineDiscountsTotal={0} grandTotal={1500}
      heldInvoices={[]} onCheckoutReady={vi.fn()} selectedCustomer={{ id: '__cash__', name: 'عميل نقدي' }}
    />);
    fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'طريقة الدفع: آجل / دين' }));
    expect(screen.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('اختَر عميلاً مسجلاً');
    expect(getAllSales()).toHaveLength(0);
    expect(getCustomerDebts()).toHaveLength(0);
  });
});
