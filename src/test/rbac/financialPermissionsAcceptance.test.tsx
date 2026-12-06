import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { APP_ROUTE_ACCESS } from '@/rbac/routeAccess';
import { PermGuard, OwnerGuard } from '@/components/auth/RouteGuards';
import { useAuth } from '@/contexts/AuthContext';
import type { Permission, UserRole } from '@/data/usersData';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const authMock = vi.mocked(useAuth);
const financialRoutes = APP_ROUTE_ACCESS.filter((route) => [
  '/sales', '/returns', '/installments', '/expenses', '/damaged',
  '/other-revenue', '/wallets', '/suppliers', '/shift-closing', '/purchase-invoices',
].includes(route.path));

const authValue = (role: UserRole, permissions: Permission[]) => ({
  user: { id: `f33-${role}`, username: role, role, fullName: role, permissions },
  isAuthenticated: true,
  hasPermission: (permission: Permission) => role === 'owner' || permissions.includes(permission),
  isOwner: () => role === 'owner',
  login: vi.fn(), logout: vi.fn(), allUsers: [], refreshUsers: vi.fn(),
  updateAppUser: vi.fn(), resetUserPassword: vi.fn(),
});

function renderGuard(route: (typeof APP_ROUTE_ACCESS)[number], role: UserRole, permissions: Permission[]) {
  authMock.mockReturnValue(authValue(role, permissions));
  const child = <span data-testid="financial-page">{route.path}</span>;
  return route.guard === 'owner'
    ? render(<MemoryRouter><OwnerGuard>{child}</OwnerGuard></MemoryRouter>)
    : render(<MemoryRouter><PermGuard perm={route.permission!}>{child}</PermGuard></MemoryRouter>);
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('F-33 financial permissions acceptance — Web/local', () => {
  it('keeps a cashier on POS/sales and denies every financial back-office action', () => {
    const cashierPermissions: Permission[] = ['pos', 'sales'];
    for (const route of financialRoutes) {
      const view = renderGuard(route, 'employee', cashierPermissions);
      const allowed = route.path === '/sales';
      if (allowed) expect(screen.getByTestId('financial-page')).toHaveTextContent(route.path);
      else expect(screen.queryByTestId('financial-page')).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it('allows an accountant only the explicitly assigned financial procedures', () => {
    const accountantPermissions: Permission[] = [
      'dashboard', 'sales', 'returns', 'installments', 'expenses', 'damaged',
      'otherRevenue', 'wallets', 'suppliers', 'shiftClosing', 'purchaseInvoices',
    ];
    for (const route of financialRoutes) {
      const view = renderGuard(route, 'user', accountantPermissions);
      expect(screen.getByTestId('financial-page')).toHaveTextContent(route.path);
      view.unmount();
    }
  });

  it('denies an inventory clerk from financial procedures and keeps owner access unrestricted', () => {
    const inventoryPermissions: Permission[] = ['inventory', 'stocktake', 'warehouse'];
    for (const route of financialRoutes) {
      const view = renderGuard(route, 'employee', inventoryPermissions);
      expect(screen.queryByTestId('financial-page')).not.toBeInTheDocument();
      view.unmount();
    }

    for (const route of financialRoutes) {
      const view = renderGuard(route, 'owner', []);
      expect(screen.getByTestId('financial-page')).toHaveTextContent(route.path);
      view.unmount();
    }
  });
});
