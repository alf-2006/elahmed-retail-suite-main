import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '@/pages/LoginPage';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ login: vi.fn() }),
}));

vi.mock('@/data/usersData', () => ({
  verifyRecoveryCode: vi.fn(),
  changePassword: vi.fn(),
  findUserByUsername: vi.fn(),
  isOwnerSetupPending: vi.fn(() => false),
  markOwnerSetupDone: vi.fn(),
  getOwnerUsername: vi.fn(() => 'admin'),
}));

describe('LoginPage session guidance', () => {
  beforeEach(() => {
    localStorage.clear();
    window.sessionStorage.clear();
  });

  it('explains that a new tab needs its own sign-in without offering a session handoff', () => {
    render(<LoginPage />);

    const notice = screen.getByTestId('session-scope-notice');
    expect(notice).toHaveAttribute('role', 'status');
    expect(notice).toHaveTextContent('عند فتح تبويب جديد، سجّل الدخول فيه مرة أخرى');
    expect(notice).toHaveTextContent('لا يتم نقل الجلسة أو الصلاحيات تلقائياً');
  });
});
