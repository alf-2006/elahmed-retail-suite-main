import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import type { Permission } from '@/data/usersData';
import UnauthorizedPage from '@/pages/UnauthorizedPage';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  return <>{children}</>;
}

export function AuthRedirect({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function PermGuard({ perm, children }: { perm: Permission; children: ReactNode }) {
  const { hasPermission } = useAuth();
  if (!hasPermission(perm)) return <UnauthorizedPage />;
  return <>{children}</>;
}

export function OwnerGuard({ children }: { children: ReactNode }) {
  const { isOwner } = useAuth();
  if (!isOwner()) return <UnauthorizedPage />;
  return <>{children}</>;
}
