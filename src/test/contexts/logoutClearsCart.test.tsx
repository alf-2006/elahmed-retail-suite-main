import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { STORAGE_KEYS } from '@/config';

function LogoutButton() {
  const { logout } = useAuth();
  return <button onClick={logout}>تسجيل الخروج</button>;
}

describe('logout', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('clears the saved POS cart so the next user does not inherit it', () => {
    localStorage.setItem(STORAGE_KEYS.CURRENT_CART, JSON.stringify([{ productId: 'p1', qty: 3 }]));
    render(
      <AuthProvider>
        <LogoutButton />
      </AuthProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    expect(localStorage.getItem(STORAGE_KEYS.CURRENT_CART)).toBeNull();
  });
});
