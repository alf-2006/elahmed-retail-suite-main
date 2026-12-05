import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LicenseGate from '@/components/license/LicenseGate';
import { SessionCartProvider, useCart } from '@/contexts/CartContext';
import { AUTH_LOGOUT_EVENT, STORAGE_KEYS } from '@/config';

const mocks = vi.hoisted(() => ({ read: vi.fn(), user: { id: 'synthetic-staff-a' } as { id: string } | null }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/data/licenseData', () => ({ getLicenseState: mocks.read, getCurrentMachineId: () => 'synthetic-machine', activateWithKey: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/repositories/productRepository', () => ({ getAllInventoryProducts: () => [] }));
const trial = { status: 'trial', daysLeft: 7, clockRolledBack: false, trialEndsAt: '2026-12-09T09:00:00Z', licenseKey: null };
function Draft() {
  const cart = useCart();
  return <><output data-testid="draft">{JSON.stringify({ customer: cart.selectedCustomer.id, cart: cart.cart, discount: cart.invoiceDiscount })}</output>
    <button onClick={() => cart.setSelectedCustomer({ id: 'synthetic-customer', name: 'Fixture' })}>choose fixture customer</button></>;
}
function App() { return <MemoryRouter><SessionCartProvider><LicenseGate><Draft /></LicenseGate></SessionCartProvider></MemoryRouter>; }
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); localStorage.clear();
  mocks.user = { id: 'synthetic-staff-a' };
  localStorage.setItem(STORAGE_KEYS.CURRENT_CART, JSON.stringify([{ product: { id: 'synthetic-product', name: 'Fixture', sellingPrice: 200, costPrice: 100, quantity: 2 }, qty: 1, lineDiscount: 0 }]));
  localStorage.setItem(STORAGE_KEYS.INVOICE_DISCOUNT, '10');
  localStorage.setItem(STORAGE_KEYS.HELD_INVOICES, '[]');
  mocks.read.mockReturnValue(trial);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('F17 session-owned draft under safe denial', () => {
  it('does not rewrite a hydrated draft when storage/license is unknown at startup', () => {
    mocks.read.mockImplementation(() => { throw new Error('synthetic unreadable license'); });
    const write = vi.spyOn(localStorage, 'setItem');
    const remove = vi.spyOn(localStorage, 'removeItem');
    render(<App />);
    expect(screen.queryByTestId('draft')).not.toBeInTheDocument();
    expect(write).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
  it('preserves exact customer, cart and discount through error -> ordinary recovery without writes during denial', () => {
    render(<App />);
    fireEvent.click(screen.getByText('choose fixture customer'));
    const before = screen.getByTestId('draft').textContent;
    const write = vi.spyOn(localStorage, 'setItem');
    const remove = vi.spyOn(localStorage, 'removeItem');
    mocks.read.mockImplementation(() => { throw new Error('synthetic unreadable license'); });
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.queryByTestId('draft')).not.toBeInTheDocument();
    expect(write).not.toHaveBeenCalled(); expect(remove).not.toHaveBeenCalled();
    mocks.read.mockReturnValue(trial);
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByTestId('draft').textContent).toBe(before);
    expect(write).not.toHaveBeenCalled(); expect(remove).not.toHaveBeenCalled();
  });
  it('does not inherit the previous customer in a different authenticated session while the gate is blocked', () => {
    const mounted = render(<App />);
    fireEvent.click(screen.getByText('choose fixture customer'));
    mocks.read.mockImplementation(() => { throw new Error('synthetic unreadable license'); });
    act(() => vi.advanceTimersByTime(60_000));
    act(() => { window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT)); });
    mocks.user = { id: 'synthetic-staff-b' };
    mounted.rerender(<App />);
    mocks.read.mockReturnValue(trial);
    act(() => vi.advanceTimersByTime(60_000));
    expect(JSON.parse(screen.getByTestId('draft').textContent!)).toEqual({ customer: '__cash__', cart: [], discount: 0 });
  });
  it('drops customer identity on a direct user-scope change without persisting it machine-wide', () => {
    const mounted = render(<App />);
    fireEvent.click(screen.getByText('choose fixture customer'));
    mocks.user = { id: 'synthetic-staff-b' };
    mounted.rerender(<App />);
    expect(JSON.parse(screen.getByTestId('draft').textContent!).customer).toBe('__cash__');
    const values = Array.from({ length: localStorage.length }, (_, i) => localStorage.getItem(localStorage.key(i)!)).join('');
    expect(values).not.toContain('synthetic-customer');
  });
});
