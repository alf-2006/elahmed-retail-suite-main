import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CartProvider, useCart } from '@/contexts/CartContext';
import CheckoutSidebar from '@/components/pos/CheckoutSidebar';
import POS from '@/pages/POS';
import { AUTH_LOGOUT_EVENT, STORAGE_KEYS } from '@/config';
import { saveProduct, getProductById } from '@/repositories/productRepository';
import { getWallets } from '@/data/walletsData';
import type { CartItem, Product } from '@/domain/types';

const effects = vi.hoisted(() => ({ toast: vi.fn(), print: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'row-test', fullName: 'Test' } }) }));
vi.mock('@/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ settings: { blockSaleWithoutStock: true } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: effects.toast }) }));
vi.mock('@/components/confirm/confirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn() }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/services/invoicePrinter', () => ({ printInvoice: effects.print }));

const product: Product = {
  id: 'independent-rows', name: 'هاتف اختبار', model: 'X', barcode: 'ROW-TEST',
  source: 'legacy', category: 'mobiles', supplier: 'Test', costPrice: 100,
  sellingPrice: 200, quantity: 99, minimumMarginPct: 0,
  createdAt: '2026-12-02', updatedAt: '2026-12-02', deletedAt: null,
};
const legacyRows = (): CartItem[] => [
  { product: { ...product }, qty: 5, lineDiscount: 20 },
  { product: { ...product, sellingPrice: 180, costPrice: 90 }, qty: 3, lineDiscount: 30 },
];
const wrapper = CartProvider;
function seed(rows = legacyRows()) {
  localStorage.setItem(STORAGE_KEYS.CURRENT_CART, JSON.stringify(rows));
}
function persistedRows(): Array<CartItem & { lineId: string }> {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_CART)!);
}
function financialStorage() {
  const drafts = new Set<string>([STORAGE_KEYS.CURRENT_CART, STORAGE_KEYS.HELD_INVOICES, STORAGE_KEYS.INVOICE_DISCOUNT]);
  return Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!)
    .filter(key => !drafts.has(key)).map(key => [key, localStorage.getItem(key)]));
}
function CheckoutHarness() {
  const cart = useCart();
  const totals = cart.getTotals();
  return <CheckoutSidebar cart={cart.cart} onUpdateQty={cart.updateCartItemQty}
    onRemove={cart.removeFromCart} onLineDiscount={cart.updateLineDiscount}
    onClearCart={cart.clearCart} onHoldInvoice={cart.holdInvoice} onShowHeld={() => {}}
    invoiceDiscount={cart.invoiceDiscount} maxInvoiceDiscount={1000} onInvoiceDiscount={cart.applyInvoiceDiscount}
    subtotal={totals.subtotal} lineDiscountsTotal={totals.discount} grandTotal={totals.total}
    heldInvoices={cart.heldInvoices} onCheckoutReady={() => {}}
    selectedCustomer={{ id: '__cash__', name: 'عميل نقدي' }} />;
}
function renderCheckout() { return render(<CartProvider><CheckoutHarness /></CartProvider>); }
function rows() { return screen.getAllByRole('listitem'); }
function qty(row: HTMLElement) { return within(row).getByRole('button', { name: /^الكمية:/ }); }
beforeEach(async () => {
  localStorage.clear();
  vi.clearAllMocks();
  saveProduct({ ...product, quantity: 8 });
  localStorage.setItem('gx_invoice_counter_sales', '73');
  await getWallets();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('independent legacy cart rows — actual provider and checkout DOM', () => {
  it('migrates legacy rows without combining prices/discounts, and persists stable unique ids across reload', () => {
    seed();
    const first = renderHook(useCart, { wrapper });
    const saved = persistedRows();
    expect(saved.map(i => [i.product.sellingPrice, i.qty, i.lineDiscount])).toEqual([[200, 5, 20], [180, 3, 30]]);
    expect(saved.every(i => typeof i.lineId === 'string' && i.lineId.length > 0)).toBe(true);
    expect(new Set(saved.map(i => i.lineId)).size).toBe(2);
    first.unmount();
    const second = renderHook(useCart, { wrapper });
    expect(persistedRows()).toEqual(saved);
    expect(second.result.current.getTotals().total).toBe(1490);
  });

  it('repairs duplicate persisted line ids without changing line snapshots', () => {
    seed(legacyRows().map(item => ({ ...item, lineId: 'duplicate' })));
    renderHook(useCart, { wrapper });
    const saved = persistedRows();
    expect(new Set(saved.map(i => i.lineId)).size).toBe(2);
    expect(saved[0].lineId).toBe('duplicate');
  });

  it('targets a line id only and refuses ambiguous product-id edits/removals', () => {
    seed();
    const { result } = renderHook(useCart, { wrapper });
    const saved = persistedRows();
    act(() => result.current.updateCartItemQty(saved[1].lineId, 2));
    expect(result.current.cart.map(i => i.qty)).toEqual([5, 2]);
    act(() => result.current.updateLineDiscount(saved[1].lineId, 40));
    expect(result.current.cart.map(i => i.lineDiscount)).toEqual([20, 40]);
    const before = result.current.cart;
    act(() => {
      result.current.updateCartItemQty(product.id, 1);
      result.current.updateLineDiscount(product.id, 1);
      result.current.removeFromCart(product.id);
    });
    expect(result.current.cart).toEqual(before);
    act(() => result.current.removeFromCart(saved[0].lineId));
    expect(result.current.cart).toEqual([expect.objectContaining({ qty: 2, lineDiscount: 40 })]);
  });

  it.each([0, 1])('caps a direct edit of row %i by combined live onhand, not its stale snapshot', index => {
    seed();
    const { result } = renderHook(useCart, { wrapper });
    const saved = persistedRows();
    act(() => result.current.updateCartItemQty(saved[index].lineId, 9));
    expect(result.current.cart.map(i => i.qty)).toEqual([5, 3]);
    expect(result.current.cartWarning).toContain('اتقيّدت');
  });

  it('retains normal scan merging but never overwrites differently-priced or discounted snapshots', () => {
    seed();
    const { result } = renderHook(useCart, { wrapper });
    const ids = persistedRows().map(i => i.lineId);
    act(() => result.current.updateCartItemQty(ids[0], 2));
    act(() => result.current.addToCart(product));
    expect(result.current.cart.map(i => [i.product.sellingPrice, i.qty, i.lineDiscount])).toEqual([[200, 2, 20], [180, 3, 30], [200, 1, 0]]);
    const newId = persistedRows()[2].lineId;
    act(() => { result.current.addToCart({ ...product, quantity: 8 }); result.current.addToCart(product); });
    expect(result.current.cart.map(i => i.qty)).toEqual([2, 3, 3]);
    expect(persistedRows()[2].lineId).toBe(newId);
    act(() => result.current.addToCart(product));
    expect(result.current.cart.map(i => i.qty)).toEqual([2, 3, 3]);
    expect(result.current.getTotals().total).toBe(1490);
  });

  it('keeps undiscounted historical prices separate from a new scan price', () => {
    seed([{ product: { ...product, sellingPrice: 150 }, qty: 2, lineDiscount: 0 }]);
    const { result } = renderHook(useCart, { wrapper });
    act(() => result.current.addToCart(product));
    expect(result.current.cart.map(i => [i.product.sellingPrice, i.qty])).toEqual([[150, 2], [200, 1]]);
    expect(result.current.getTotals().total).toBe(500);
  });

  it('does not multiply identical legacy rows on scan and checks aggregate across snapshots', () => {
    seed([5, 2].map(qty => ({ product, qty, lineDiscount: 0 })));
    const { result } = renderHook(useCart, { wrapper });
    act(() => result.current.addToCart(product));
    expect(result.current.cart.map(i => i.qty)).toEqual([6, 2]);
    act(() => result.current.addToCart(product));
    expect(result.current.cart.map(i => i.qty)).toEqual([6, 2]);
  });

  it.each([0, 1])('DOM edits and removes only selected row %i, with zero financial mutations', index => {
    seed();
    const before = financialStorage();
    renderCheckout();
    fireEvent.click(qty(rows()[index]));
    const input = within(rows()[index]).getByRole('spinbutton', { name: 'تعديل الكمية' });
    fireEvent.change(input, { target: { value: '2' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(rows().map(row => qty(row).textContent)).toEqual(index === 0 ? ['2', '3'] : ['5', '2']);
    fireEvent.click(within(rows()[index]).getByRole('button', { name: /تطبيق خصم/ }));
    fireEvent.change(within(rows()[index]).getByRole('spinbutton', { name: `خصم على ${product.name}` }), { target: { value: '40' } });
    expect(persistedRows().map(i => i.lineDiscount)).toEqual(index === 0 ? [40, 30] : [20, 40]);
    fireEvent.click(within(rows()[index]).getByRole('button', { name: /حذف/ }));
    expect(rows()).toHaveLength(1);
    expect(persistedRows()[0].product.sellingPrice).toBe(index === 0 ? 180 : 200);
    expect(financialStorage()).toEqual(before);
    expect(getProductById(product.id)?.quantity).toBe(8);
    expect(effects.print).not.toHaveBeenCalled();
  });

  it('keeps the surviving row DOM/editor when deleting its same-product sibling (unique React keys)', () => {
    seed();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderCheckout();
    const survivor = rows()[1];
    fireEvent.click(within(survivor).getByRole('button', { name: /تطبيق خصم/ }));
    fireEvent.click(within(rows()[0]).getByRole('button', { name: /حذف/ }));
    expect(rows()).toEqual([survivor]);
    expect(within(survivor).getByRole('spinbutton', { name: `خصم على ${product.name}` })).toHaveValue(30);
    expect(errors.mock.calls.flat().join(' ')).not.toMatch(/same key/);
  });

  it('routes focused +/-/Delete to only the second row and respects combined stock', () => {
    seed();
    renderCheckout();
    rows()[1].focus();
    fireEvent.keyDown(window, { key: '-' });
    expect(persistedRows().map(i => i.qty)).toEqual([5, 2]);
    fireEvent.keyDown(window, { key: '+' });
    fireEvent.keyDown(window, { key: '+' });
    expect(persistedRows().map(i => i.qty)).toEqual([5, 3]);
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(persistedRows().map(i => i.qty)).toEqual([5]);
  });

  it('routes quantity buttons and discount removal to the selected row only', () => {
    seed();
    renderCheckout();
    fireEvent.click(within(rows()[1]).getByRole('button', { name: /تقليل كمية/ }));
    expect(persistedRows().map(i => i.qty)).toEqual([5, 2]);
    fireEvent.click(within(rows()[1]).getByRole('button', { name: /زيادة كمية/ }));
    fireEvent.click(within(rows()[1]).getByRole('button', { name: /زيادة كمية/ }));
    expect(persistedRows().map(i => i.qty)).toEqual([5, 3]);
    fireEvent.click(within(rows()[1]).getByRole('button', { name: /تطبيق خصم/ }));
    fireEvent.click(within(rows()[1]).getByRole('button', { name: 'إزالة الخصم' }));
    expect(persistedRows().map(i => i.lineDiscount)).toEqual([20, 0]);
  });

  it('routes page-level +/-/Delete to only the first row, without double-handling focused-row shortcuts', () => {
    seed();
    render(<CartProvider><POS /></CartProvider>);
    fireEvent.keyDown(document.body, { key: '-' });
    expect(persistedRows().map(i => i.qty)).toEqual([4, 3]);
    fireEvent.keyDown(document.body, { key: '+' });
    fireEvent.keyDown(document.body, { key: '+' });
    expect(persistedRows().map(i => i.qty)).toEqual([5, 3]);
    rows()[1].focus();
    fireEvent.keyDown(rows()[1], { key: '-' });
    expect(persistedRows().map(i => i.qty)).toEqual([5, 2]);
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: 'Delete' });
    expect(persistedRows().map(i => i.qty)).toEqual([2]);
    expect(persistedRows()[0].product.sellingPrice).toBe(180);
  });

  it('rechecks a reduced live onhand on edit, clamps only that line discount and leaves its sibling intact', () => {
    seed();
    const { result } = renderHook(useCart, { wrapper });
    const saved = persistedRows();
    act(() => result.current.updateLineDiscount(saved[0].lineId, 900));
    saveProduct({ ...product, quantity: 5 });
    act(() => result.current.updateCartItemQty(saved[0].lineId, 9));
    expect(result.current.cart.map(i => [i.qty, i.lineDiscount])).toEqual([[2, 400], [3, 30]]);
    expect(result.current.cart[1].product.sellingPrice).toBe(180);
    expect(() => result.current.getTotals()).not.toThrow();
  });

  it('removes only the selected row for zero quantity and rejects non-finite draft edits', () => {
    seed();
    const { result } = renderHook(useCart, { wrapper });
    const saved = persistedRows();
    act(() => { result.current.updateCartItemQty(saved[1].lineId, NaN); result.current.updateCartItemQty(saved[1].lineId, Infinity); });
    expect(result.current.cart.map(i => i.qty)).toEqual([5, 3]);
    act(() => result.current.updateCartItemQty(saved[1].lineId, 0));
    expect(result.current.cart.map(i => i.qty)).toEqual([5]);
  });

  it('keeps line money caps independent from quantities on cheaper sibling snapshots', () => {
    const pricey = { ...product, sellingPrice: 30_000_000, costPrice: 10_000_000 };
    seed([{ product: pricey, qty: 1, lineDiscount: 0 }, { product, qty: 3, lineDiscount: 0 }]);
    const { result } = renderHook(useCart, { wrapper });
    act(() => result.current.updateCartItemQty(persistedRows()[0].lineId, 8));
    expect(result.current.cart.map(i => i.qty)).toEqual([3, 3]);
  });

  it('automatically holds a current draft with its ids before restoring legacy same-product rows', () => {
    localStorage.setItem(STORAGE_KEYS.HELD_INVOICES, JSON.stringify([{ id: 'old-held', cart: legacyRows(), discount: 0, heldAt: '2026-12-01' }]));
    const { result } = renderHook(useCart, { wrapper });
    act(() => result.current.addToCart(product));
    const current = persistedRows();
    act(() => result.current.restoreInvoice('old-held'));
    expect(result.current.heldInvoices[0].cart).toEqual(current);
    expect(result.current.cart.map(i => [i.qty, i.lineDiscount])).toEqual([[5, 20], [3, 30]]);
  });

  it('preserves ids and historical rows in hold/restore, then logout clears current draft only', () => {
    localStorage.setItem(STORAGE_KEYS.HELD_INVOICES, JSON.stringify([{ id: 'old-held', cart: legacyRows(), discount: 10, heldAt: '2026-12-01' }]));
    const { result, unmount } = renderHook(useCart, { wrapper });
    act(() => result.current.restoreInvoice('old-held'));
    const saved = persistedRows();
    expect(new Set(saved.map(i => i.lineId)).size).toBe(2);
    act(() => result.current.holdInvoice());
    const heldId = result.current.heldInvoices[0].id;
    act(() => result.current.restoreInvoice(heldId));
    expect(persistedRows()).toEqual(saved);
    expect(result.current.invoiceDiscount).toBe(10);
    act(() => result.current.holdInvoice());
    act(() => result.current.addToCart(product));
    act(() => window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT)));
    expect(result.current.cart).toHaveLength(0);
    expect(localStorage.getItem(STORAGE_KEYS.CURRENT_CART)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.INVOICE_DISCOUNT)).toBeNull();
    expect(result.current.heldInvoices).toHaveLength(1);
    unmount();
    const reload = renderHook(useCart, { wrapper });
    act(() => reload.result.current.restoreInvoice(reload.result.current.heldInvoices[0].id));
    expect(persistedRows()).toEqual(saved);
  });
});
