import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { CartProvider, useCart } from '@/contexts/CartContext';
import { STORAGE_KEYS } from '@/config';
import { saveUsers } from '@/data/usersData';

function SessionHarness() {
  const { user, login, logout } = useAuth();
  const { cart, invoiceDiscount } = useCart();

  return (
    <>
      <output data-testid="current-user">{user?.username ?? 'signed-out'}</output>
      <output data-testid="cart-size">{cart.length}</output>
      <output data-testid="invoice-discount">{invoiceDiscount}</output>
      <button onClick={() => void login('staff-one', 'one-password')}>دخول الأول</button>
      <button onClick={() => void login('staff-two', 'two-password')}>دخول الثاني</button>
      <button onClick={logout}>تسجيل الخروج</button>
    </>
  );
}

describe('logout', () => {
  beforeEach(() => {
    localStorage.clear();
    saveUsers([
      {
        id: 'staff-1',
        username: 'staff-one',
        password: 'one-password',
        fullName: 'Staff One',
        role: 'employee',
        permissions: ['pos'],
        active: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'staff-2',
        username: 'staff-two',
        password: 'two-password',
        fullName: 'Staff Two',
        role: 'employee',
        permissions: ['pos'],
        active: true,
        createdAt: '2026-01-02T00:00:00.000Z',
      },
    ]);
  });

  it('clears cart memory, discounts, and persistence between two staff sessions in one SPA', async () => {
    localStorage.setItem(STORAGE_KEYS.CURRENT_CART, JSON.stringify([{
      product: { id: 'p1', sellingPrice: 100, costPrice: 80 },
      qty: 3,
      lineDiscount: 0,
    }]));
    localStorage.setItem(STORAGE_KEYS.INVOICE_DISCOUNT, JSON.stringify(25));

    render(
      <AuthProvider>
        <CartProvider>
          <SessionHarness />
        </CartProvider>
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('cart-size')).toHaveTextContent('1'));
    fireEvent.click(screen.getByRole('button', { name: 'دخول الأول' }));
    await waitFor(() => expect(screen.getByTestId('current-user')).toHaveTextContent('staff-one'));
    expect(screen.getByTestId('cart-size')).toHaveTextContent('1');
    expect(screen.getByTestId('invoice-discount')).toHaveTextContent('25');

    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    await waitFor(() => expect(screen.getByTestId('current-user')).toHaveTextContent('signed-out'));
    expect(screen.getByTestId('cart-size')).toHaveTextContent('0');
    expect(screen.getByTestId('invoice-discount')).toHaveTextContent('0');
    expect(localStorage.getItem(STORAGE_KEYS.CURRENT_CART)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.INVOICE_DISCOUNT)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'دخول الثاني' }));
    await waitFor(() => expect(screen.getByTestId('current-user')).toHaveTextContent('staff-two'));
    expect(screen.getByTestId('cart-size')).toHaveTextContent('0');
    expect(screen.getByTestId('invoice-discount')).toHaveTextContent('0');
  });
});
