import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { CartProvider, useCart } from '@/contexts/CartContext';
import { STORAGE_KEYS } from '@/config';
import { getUsers, saveUsers } from '@/data/usersData';

type TrackLogin = (attempt: Promise<{ success: boolean }>) => void;

function SessionHarness({ trackLogin }: { trackLogin: TrackLogin }) {
  const { user, login, logout } = useAuth();
  const { cart, invoiceDiscount } = useCart();

  return (
    <>
      <output data-testid="current-user">{user?.username ?? 'signed-out'}</output>
      <output data-testid="cart-size">{cart.length}</output>
      <output data-testid="invoice-discount">{invoiceDiscount}</output>
      <button onClick={() => trackLogin(login('staff-one', 'one-password'))}>دخول الأول</button>
      <button onClick={() => trackLogin(login('staff-two', 'two-password'))}>دخول الثاني</button>
      <button onClick={logout}>تسجيل الخروج</button>
    </>
  );
}

describe('logout', () => {
  beforeAll(async () => {
    // usersData starts an async default-owner hash on import. Wait for that
    // existing initialization before replacing users with the staff fixture;
    // otherwise its late save can overwrite staff during the real login below.
    await waitFor(() => expect(getUsers().find(user => user.role === 'owner')?.salt).toBeTruthy());
  });

  beforeEach(() => {
    localStorage.clear();
    window.sessionStorage.clear();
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

    // Login migrates these fixtures with real async PBKDF2. Await the specific
    // click's result instead of racing authentication against waitFor's 1s.
    const attempts: Promise<{ success: boolean }>[] = [];
    async function clickLogin(name: string) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name }));
        expect(attempts).toHaveLength(1);
        await expect(attempts.shift()!).resolves.toMatchObject({ success: true });
      });
    }
    render(
      <AuthProvider>
        <CartProvider>
          <SessionHarness trackLogin={attempt => attempts.push(attempt)} />
        </CartProvider>
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('cart-size')).toHaveTextContent('1'));
    await clickLogin('دخول الأول');
    expect(screen.getByTestId('current-user')).toHaveTextContent('staff-one');
    expect(screen.getByTestId('cart-size')).toHaveTextContent('1');
    expect(screen.getByTestId('invoice-discount')).toHaveTextContent('25');

    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    await waitFor(() => expect(screen.getByTestId('current-user')).toHaveTextContent('signed-out'));
    expect(screen.getByTestId('cart-size')).toHaveTextContent('0');
    expect(screen.getByTestId('invoice-discount')).toHaveTextContent('0');
    expect(localStorage.getItem(STORAGE_KEYS.CURRENT_CART)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.INVOICE_DISCOUNT)).toBeNull();

    await clickLogin('دخول الثاني');
    expect(screen.getByTestId('current-user')).toHaveTextContent('staff-two');
    expect(screen.getByTestId('cart-size')).toHaveTextContent('0');
    expect(screen.getByTestId('invoice-discount')).toHaveTextContent('0');
  });
});
