import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_IFRAME_SRC_DOC } from '@/demo/DemoPage';
import { addDemoProduct, checkoutDemo, createDemoState, demoCartTotal } from '@/demo/demoModel';

function loadDemo(cart?: string[], stock = 8) {
  const parsed = new DOMParser().parseFromString(DEMO_IFRAME_SRC_DOC, 'text/html');
  document.body.innerHTML = parsed.body.innerHTML;
  let script = parsed.querySelector('script')!.textContent!;
  // Unit-test fixture at initialization, not a live app or sandbox escape.
  if (cart) script = script.replace('  state=fresh();render();', `  state=fresh();state.cart=${JSON.stringify(cart)};state.products[0].stock=${stock};render();`);
  new Function('window', 'document', script)(window, document);
}
const click = (id: string) => (document.getElementById(id) as HTMLButtonElement).click();
const phoneClick = () => (document.querySelector('[data-id="phone"]') as HTMLButtonElement).click();
const rows = () => document.querySelectorAll('#cart .cart-row').length;
const activity = () => ({ sales: document.getElementById('sales')!.innerHTML, count: document.getElementById('sales-count')!.textContent, total: document.getElementById('sales-total')!.textContent });
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

describe('demo stock guard — model', () => {
  it('caps repeated additions at eight and accepts exactly eight units', () => {
    let state = createDemoState();
    for (let i = 0; i < 8; i++) state = addDemoProduct(state, 'phone');
    expect(addDemoProduct(state, 'phone')).toBe(state);
    expect(demoCartTotal(state)).toBe(99920);
    const sold = checkoutDemo(state);
    expect(sold.products[0].stock).toBe(0);
    expect(sold.sales[0]).toMatchObject({ id: 'DEMO-0003', total: 99920 });
    expect(addDemoProduct(sold, 'phone')).toBe(sold);
    expect(checkoutDemo(sold)).toBe(sold);
  });
  it('allows eight separate sales and refuses the ninth without consuming an invoice', () => {
    let state = createDemoState();
    for (let i = 0; i < 8; i++) state = checkoutDemo(addDemoProduct(state, 'phone'));
    expect(state.products[0].stock).toBe(0);
    expect(state.sales).toHaveLength(10);
    expect(state.sales[0].id).toBe('DEMO-0010');
    expect(checkoutDemo(addDemoProduct(state, 'phone'))).toBe(state);
  });
  it.each([
    { cart: Array(9).fill('phone'), stock: 8 },
    { cart: ['charger', ...Array(9).fill('phone')], stock: 8 },
    { cart: Array(8).fill('phone'), stock: 7 },
    { cart: ['charger', 'missing'], stock: 8 },
  ])('rejects the whole checkout unchanged: %j', ({ cart, stock }) => {
    const state = createDemoState();
    state.cart = cart;
    state.products[0].stock = stock;
    const before = JSON.stringify(state);
    expect(checkoutDemo(state)).toBe(state);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('demo stock guard — actual iframe script in isolated test DOM', () => {
  it('prevents ninth click, sells eight and does not change real-number test sentinels', () => {
    localStorage.setItem('gx_invoice_counter_sales', '73');
    localStorage.setItem('test_real_sales', '[{"total":112410}]');
    localStorage.setItem('test_real_wallet', '600000');
    const before = Array.from({ length: localStorage.length }, (_, i) => { const key = localStorage.key(i)!; return [key, localStorage.getItem(key)]; });
    const write = vi.spyOn(localStorage, 'setItem');
    const read = vi.spyOn(localStorage, 'getItem');
    loadDemo();
    for (let i = 0; i < 9; i++) phoneClick();
    expect(rows()).toBe(8);
    expect((document.querySelector('[data-id="phone"]') as HTMLButtonElement).disabled).toBe(true);
    click('checkout');
    expect(document.getElementById('sales-count')!.textContent).toBe('3');
    expect(document.getElementById('sales')!.textContent).toContain('DEMO-0003');
    expect(document.getElementById('sales-total')!.textContent).toBe(new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(100490) + ' ج.م');
    expect(document.querySelector('[data-id="phone"] .stock')!.textContent).toBe('المتاح 0');
    const sold = activity();
    phoneClick(); click('checkout');
    expect(rows()).toBe(0);
    expect(activity()).toEqual(sold);
    expect(write).not.toHaveBeenCalled(); expect(read).not.toHaveBeenCalled();
    read.mockRestore();
    for (const [key, value] of before) expect(localStorage.getItem(key!)).toBe(value);
    click('reset');
    expect(document.getElementById('sales-count')!.textContent).toBe('2');
    expect((document.querySelector('[data-id="phone"]') as HTMLButtonElement).disabled).toBe(false);
  });
  it.each([
    { cart: Array(9).fill('phone'), stock: 8 },
    { cart: ['charger', ...Array(9).fill('phone')], stock: 8 },
    { cart: Array(8).fill('phone'), stock: 7 },
    { cart: ['charger', 'missing'], stock: 8 },
  ])('refuses invalid test cart without invoice/financial/stock mutation: %j', ({ cart, stock }) => {
    loadDemo(cart, stock);
    const before = activity();
    const products = document.getElementById('products')!.innerHTML;
    click('checkout');
    expect(activity()).toEqual(before);
    expect(document.getElementById('products')!.innerHTML).toBe(products);
    expect(rows()).toBe(cart.length);
    expect(document.getElementById('stock-error')!.textContent).toContain('المخزون');
  });
});
