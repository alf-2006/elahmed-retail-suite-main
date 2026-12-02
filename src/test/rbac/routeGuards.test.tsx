import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_ROUTE_ACCESS } from '@/rbac/routeAccess';
import { AuthRedirect, OwnerGuard, PermGuard, ProtectedRoute } from '@/components/auth/RouteGuards';
import { useAuth } from '@/contexts/AuthContext';
import type { Permission } from '@/data/usersData';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: vi.fn(),
}));

const authMock = vi.mocked(useAuth);
const guardedRoutes = APP_ROUTE_ACCESS.filter((route) => route.guard === 'permission' || route.guard === 'owner');
const permissionRoutes = APP_ROUTE_ACCESS.filter((route) => route.guard === 'permission');
const ownerRoutes = APP_ROUTE_ACCESS.filter((route) => route.guard === 'owner');

const authValue = (role: string, permissions: Permission[], isAuthenticated = true) => ({
  user: isAuthenticated ? { id: role, username: role, role: role as never, fullName: role, permissions } : null,
  isAuthenticated,
  hasPermission: (permission: Permission) => role === 'owner' || permissions.includes(permission),
  isOwner: () => role === 'owner',
  login: vi.fn(),
  logout: vi.fn(),
  allUsers: [],
  refreshUsers: vi.fn(),
  updateAppUser: vi.fn(),
  resetUserPassword: vi.fn(),
});

function renderRouteGuard(route: (typeof APP_ROUTE_ACCESS)[number]) {
  const child = <span data-testid="guarded-page">{route.path}</span>;
  if (route.guard === 'permission') {
    return render(<MemoryRouter><PermGuard perm={route.permission!}>{child}</PermGuard></MemoryRouter>);
  }
  if (route.guard === 'owner') {
    return render(<MemoryRouter><OwnerGuard>{child}</OwnerGuard></MemoryRouter>);
  }
  throw new Error(`Unsupported test route guard: ${route.guard}`);
}

describe('RBAC route matrix — defensive component coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('documents every guarded route and keeps permission routes tied to a permission', () => {
    expect(guardedRoutes.length).toBe(39);
    expect(permissionRoutes.every((route) => route.permission)).toBe(true);
    expect(ownerRoutes.map((route) => route.path)).toEqual(['/users', '/diagnostics']);
    expect(APP_ROUTE_ACCESS.find((route) => route.path === '/inventory')).toMatchObject({
      guard: 'redirect',
      redirectTo: '/mobiles',
    });
    expect(APP_ROUTE_ACCESS.find((route) => route.path === '/help')?.guard).toBe('auth-only');
  });

  it('allows the owner through every documented guarded route', () => {
    authMock.mockReturnValue(authValue('owner', []));

    for (const route of guardedRoutes) {
      const view = renderRouteGuard(route);
      expect(screen.getByTestId('guarded-page')).toHaveTextContent(route.path);
      view.unmount();
    }
  });

  it.each(['user', 'super_admin', 'admin', 'employee', 'manager', 'viewer'])(
    'denies %s by default on every guarded route when no page permission is assigned',
    (role) => {
      authMock.mockReturnValue(authValue(role, []));

      for (const route of guardedRoutes) {
        const view = renderRouteGuard(route);
        expect(screen.queryByTestId('guarded-page')).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'غير مصرح' })).toBeInTheDocument();
        view.unmount();
      }
    },
  );

  it('applies a custom user permission to the matching pages only, while keeping owner routes closed', () => {
    authMock.mockReturnValue(authValue('user', ['sales', 'dashboard']));

    for (const route of permissionRoutes) {
      const view = renderRouteGuard(route);
      const expected = route.permission === 'sales' || route.permission === 'dashboard';
      if (expected) {
        expect(screen.getByTestId('guarded-page')).toBeInTheDocument();
      } else {
        expect(screen.queryByTestId('guarded-page')).not.toBeInTheDocument();
      }
      view.unmount();
    }

    for (const route of ownerRoutes) {
      const view = renderRouteGuard(route);
      expect(screen.queryByTestId('guarded-page')).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it('redirects unauthenticated users to login through the protected guard', () => {
    authMock.mockReturnValue(authValue('anonymous', [], false));

    render(
      <MemoryRouter initialEntries={['/sales']}>
        <Routes>
          <Route path="/sales" element={<ProtectedRoute><span data-testid="protected-page">sales</span></ProtectedRoute>} />
          <Route path="/login" element={<span data-testid="login-page">login</span>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('protected-page')).not.toBeInTheDocument();
    expect(screen.getByTestId('login-page')).toBeInTheDocument();
  });

  it('keeps public login rendering for a signed-out user and redirects an active session home', () => {
    authMock.mockReturnValue(authValue('anonymous', [], false));
    const signedOut = render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<AuthRedirect><span data-testid="login-page">login</span></AuthRedirect>} />
          <Route path="/" element={<span data-testid="home-page">home</span>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('login-page')).toBeInTheDocument();
    signedOut.unmount();

    authMock.mockReturnValue(authValue('owner', []));
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<AuthRedirect><span data-testid="login-page">login</span></AuthRedirect>} />
          <Route path="/" element={<span data-testid="home-page">home</span>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('login-page')).not.toBeInTheDocument();
    expect(screen.getByTestId('home-page')).toBeInTheDocument();
  });
});
