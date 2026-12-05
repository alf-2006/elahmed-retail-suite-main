import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutSidebar from '@/components/pos/CheckoutSidebar';
import { STORAGE_KEYS } from '@/config';
import { invalidateBatchesCache } from '@/data/batchesData';
import type { CartLine, Product } from '@/domain/types';
import { withUncontendedCheckoutLock } from '@/test/checkoutLockFixture';
import { seedOrdinaryTrial } from '@/test/licenseFixture';

withUncontendedCheckoutLock();

// Bypass setup.ts's plain-object localStorage mock with jsdom's Storage engine.
Object.defineProperty(globalThis, 'localStorage', { value: window.sessionStorage, writable: true });

const effects = vi.hoisted(() => ({
  saveSale: vi.fn(), saveMovements: vi.fn(), saveAuditEntries: vi.fn(),
  incrementProductQuantity: vi.fn(), recordSalePayment: vi.fn(), printInvoice: vi.fn(),
  getAllInventoryProducts: vi.fn(), toast: vi.fn(), clearCart: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'local', fullName: 'Local tester' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: effects.toast }) }));
vi.mock('@/components/confirm/confirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn() }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/repositories/saleRepository', () => ({ saveSale: effects.saveSale }));
vi.mock('@/repositories/stockRepository', () => ({ saveMovements: effects.saveMovements }));
vi.mock('@/repositories/auditRepository', () => ({ saveAuditEntries: effects.saveAuditEntries }));
vi.mock('@/repositories/productRepository', () => ({
  getAllInventoryProducts: effects.getAllInventoryProducts,
  incrementProductQuantity: effects.incrementProductQuantity,
}));
vi.mock('@/data/walletsData', () => ({ recordSalePayment: effects.recordSalePayment }));
vi.mock('@/services/invoicePrinter', () => ({ printInvoice: effects.printInvoice }));
vi.mock('@/data/blacklistData', () => ({ findBlacklistedProduct: () => undefined }));
// Deliberately model a child callback without UI guards. No service/FIFO mocks:
// PR #242 covers the guarded child; this test covers the missing commit boundary.
vi.mock('@/components/pos/PaymentStep', () => ({
  default: ({ onConfirm }: { onConfirm: (method: 'cash', tendered: number) => void }) => (
    <div>
      <button onClick={() => onConfirm('cash', 999999999)}>invalid callback</button>
      <button onClick={() => onConfirm('cash', 200)}>normal callback</button>
    </div>
  ),
}));
const product: Product = {
  id: 'f24-local', name: 'F24 synthetic phone', model: 'fixture', barcode: 'F24',
  category: 'mobiles', source: 'mobile', supplier: 'fixture', quantity: 2,
  sellingPrice: 180, costPrice: 100, minimumMarginPct: 0,
  createdAt: '2026-01-01', updatedAt: '2026-01-01', deletedAt: null,
};
function renderSidebar(grandTotal = 180) {
  const cart: CartLine[] = [{ lineId: 'test-line', product, qty: 1, lineDiscount: 0 }];
  render(<CheckoutSidebar cart={cart} onUpdateQty={vi.fn()} onRemove={vi.fn()}
    onLineDiscount={vi.fn()} onClearCart={effects.clearCart} onHoldInvoice={vi.fn()}
    onShowHeld={vi.fn()} invoiceDiscount={0} maxInvoiceDiscount={180}
    onInvoiceDiscount={vi.fn()} subtotal={180} lineDiscountsTotal={0}
    grandTotal={grandTotal} heldInvoices={[]} onCheckoutReady={vi.fn()}
    selectedCustomer={{ id: '__cash__', name: 'عميل نقدي' }} />);
  fireEvent.click(screen.getByRole('button', { name: /إتمام البيع/ }));
}
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  seedOrdinaryTrial();
  localStorage.setItem(STORAGE_KEYS.MACHINE_ID, 'f24-local-machine');
  localStorage.setItem('gx_invoice_counter_sales', '7');
  localStorage.setItem(STORAGE_KEYS.BATCHES, JSON.stringify([{
    id: 'f24-batch', productId: product.id, inventoryType: 'mobiles', productName: product.name,
    costPrice: 100, salePrice: 180, quantity: 2, remainingQty: 2,
    purchaseDate: '2026-01-01', supplier: 'fixture', notes: '',
    createdAt: '2026-01-01', updatedAt: '2026-01-01',
  }]));
  invalidateBatchesCache();
  effects.getAllInventoryProducts.mockReturnValue([product]);
  effects.recordSalePayment.mockResolvedValue(undefined);
});
describe('F-19 tender: CheckoutSidebar commit boundary', () => {
  it('rejects an invalid child callback before sale, stock, cash, audit, print and FIFO writes', async () => {
    const before = localStorage.getItem(STORAGE_KEYS.BATCHES);
    renderSidebar();
    fireEvent.click(screen.getByText('invalid callback'));
    await waitFor(() => expect(effects.toast).toHaveBeenCalledWith(expect.objectContaining({
      description: expect.stringContaining('الفكة أكبر'), variant: 'destructive',
    })));
    for (const fn of [effects.saveSale, effects.saveMovements, effects.saveAuditEntries,
      effects.incrementProductQuantity, effects.recordSalePayment, effects.printInvoice, effects.clearCart]) {
      expect(fn).not.toHaveBeenCalled();
    }
    expect(localStorage.getItem(STORAGE_KEYS.BATCHES)).toBe(before);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('7');
    expect(screen.queryByText('تمت العملية!')).not.toBeInTheDocument();
  });
  it('saves an ordinary 200 payment once and computes 20 change from the committed total, not stale props', async () => {
    renderSidebar(190);
    fireEvent.click(screen.getByText('normal callback'));
    await waitFor(() => expect(effects.printInvoice).toHaveBeenCalledTimes(1));
    for (const fn of [effects.saveSale, effects.saveMovements, effects.saveAuditEntries,
      effects.incrementProductQuantity, effects.recordSalePayment, effects.clearCart]) {
      expect(fn).toHaveBeenCalledTimes(1);
    }
    expect(effects.saveSale).toHaveBeenCalledWith(expect.objectContaining({ total: 180 }));
    expect(screen.getByText(/٢٠ ج\.م/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.BATCHES)!)[0].remainingQty).toBe(1);
  });
});
