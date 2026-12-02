import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { STORAGE_KEYS } from '@/config';

const { fakeUser } = vi.hoisted(() => ({
  fakeUser: {
    id: 'employee-1',
    username: 'cashier',
    password: 'plain-password',
    fullName: 'كاشير الاختبار',
    role: 'employee' as const,
    permissions: ['pos'] as const,
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    mustChangePassword: false,
  },
}));

vi.mock('@/data/usersData', () => ({
  getUsers: vi.fn(() => [fakeUser]),
  getUserById: vi.fn((id: string) => id === fakeUser.id ? fakeUser : undefined),
  findUserByUsername: vi.fn((username: string) => username === fakeUser.username ? fakeUser : undefined),
  updateUser: vi.fn(),
  changePassword: vi.fn(),
  isPasswordHashed: vi.fn(() => false),
  verifyPassword: vi.fn(),
  migratePasswordToHash: vi.fn(),
}));

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

describe('AuthContext tab-scoped sessions', () => {
  beforeEach(() => {
    localStorage.clear();
    window.sessionStorage.clear();
  });

  it('stores the authenticated identity only in the current tab session', async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await expect(result.current.login('cashier', 'plain-password')).resolves.toEqual({ success: true });
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(window.sessionStorage.getItem(STORAGE_KEYS.AUTH_USER)).toContain('employee-1');
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_USER)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)).toBeNull();
  });

  it('does not authenticate a fresh tab from the previous tab session', async () => {
    const firstTab = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await expect(firstTab.result.current.login('cashier', 'plain-password')).resolves.toEqual({ success: true });
    });
    firstTab.unmount();

    // A new browser tab has a separate sessionStorage, even though machine-bound
    // metadata such as the session version remains in localStorage.
    window.sessionStorage.clear();
    const newTab = renderHook(() => useAuth(), { wrapper });

    expect(newTab.result.current.isAuthenticated).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_USER)).toBeNull();
  });
});
