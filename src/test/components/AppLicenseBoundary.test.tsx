import type { ReactNode } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';

const mocks = vi.hoisted(() => ({ read: vi.fn(), backup: vi.fn(), preload: vi.fn(), migrate: vi.fn(), ai: vi.fn(), authenticated: true, safeDemo: false }));
vi.mock('@/components/ui/toaster', () => ({ Toaster: () => null }));
vi.mock('@/components/ui/sonner', () => ({ Toaster: () => null }));
vi.mock('@/components/ui/tooltip', () => ({ TooltipProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/components/ErrorBoundary', () => ({ ErrorBoundary: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/contexts/SettingsContext', () => ({ SettingsProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/contexts/ThemeContext', () => ({ ThemeProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/contexts/LanguageContext', () => ({ LanguageProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/contexts/AuthContext', () => ({ AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>, useAuth: () => ({ isAuthenticated: mocks.authenticated }) }));
vi.mock('@/contexts/UserActivityContext', () => ({ UserActivityProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
// Expose only SessionCartProvider: accidentally reintroducing CartProvider fails this test.
vi.mock('@/contexts/CartContext', () => ({ SessionCartProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/components/ConfirmDialog', () => ({ ConfirmProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/layouts/MainLayout', () => ({ default: () => <div>protected-layout</div> }));
vi.mock('@/pages/LoginPage', () => ({ default: () => <div>login-route</div> }));
vi.mock('@/pages/Dashboard', () => ({ default: () => <div>dashboard-route</div> }));
vi.mock('@/pages/NotFound', () => ({ default: () => null }));
vi.mock('@/pages/UnauthorizedPage', () => ({ default: () => null }));
vi.mock('@/demo/DemoPage', () => ({ default: () => <div>isolated-demo</div> }));
vi.mock('@/demo/demoRoute', () => ({ isSafeDemoLocation: () => mocks.safeDemo }));
vi.mock('@/data/machineId', () => ({}));
vi.mock('@/data/licenseData', () => ({ getLicenseState: mocks.read, getCurrentMachineId: () => 'synthetic-machine', activateWithKey: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/data/backupData', () => ({ executeAutoBackupIfDue: mocks.backup }));
vi.mock('@/hooks/useFastData', () => ({ preloadDashboardData: mocks.preload }));
vi.mock('@/data/migrations/batchMigration', () => ({ migrateLegacyDataToBatches: mocks.migrate }));
vi.mock('@/data/migrations/migrationUsedMerge', () => ({ migrateUsedMerge: mocks.migrate }));
vi.mock('@/data/migrations/barcodeCleanup', () => ({ migrateBarcodes: mocks.migrate }));
vi.mock('@/data/repairsData', () => ({ migrateRepairTicketParts: mocks.migrate, syncRepairsToLegacy: mocks.migrate }));
vi.mock('@/lib/storageMigration', () => ({ runStorageMigrations: mocks.migrate }));
vi.mock('@/services/aiNotificationsService', () => ({ runAiNotificationsAnalysis: mocks.ai }));
vi.mock('@/components/LocalStorageSizeMonitor', () => ({ LocalStorageSizeMonitor: () => null }));

const trial = { status: 'trial', daysLeft: 7, clockRolledBack: false, trialEndsAt: '2026-12-09T09:00:00Z', licenseKey: null };
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.authenticated = true;
  mocks.safeDemo = false;
  mocks.ai.mockResolvedValue(undefined);
  window.history.replaceState({}, '', '/');
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const noRunners = () => { for (const fn of [mocks.backup, mocks.preload, mocks.migrate, mocks.ai]) expect(fn).not.toHaveBeenCalled(); };

describe('F17 actual App license composition', () => {
  it.each(['expired', 'error', 'pending'])('does not mount protected layout or write-capable runners at %s startup', async status => {
    mocks.read.mockImplementation(() => {
      if (status === 'error') throw new Error('synthetic read error');
      return status === 'pending' ? undefined : { ...trial, status: 'expired', daysLeft: 0 };
    });
    await act(async () => { render(<App />); });
    expect(screen.queryByText('protected-layout')).not.toBeInTheDocument();
    noRunners();
  });
  it('keeps the real unauthenticated login route available without shop jobs when the license read fails', async () => {
    mocks.authenticated = false;
    window.history.replaceState({}, '', '/login');
    mocks.read.mockImplementation(() => { throw new Error('synthetic read error'); });
    await act(async () => { render(<App />); });
    expect(screen.getByText('login-route')).toBeInTheDocument();
    noRunners();
  });
  it('resumes protected jobs only after an ordinary affirmative recovery', async () => {
    mocks.read.mockImplementation(() => { throw new Error('synthetic read error'); });
    await act(async () => { render(<App />); });
    noRunners();
    mocks.read.mockReturnValue(trial);
    await act(async () => { vi.advanceTimersByTime(60_000); });
    expect(screen.getByText('protected-layout')).toBeInTheDocument();
    expect(mocks.backup).toHaveBeenCalledTimes(1);
    expect(mocks.preload).toHaveBeenCalledTimes(1);
    expect(mocks.migrate).toHaveBeenCalledTimes(6);
    expect(mocks.ai).toHaveBeenCalledTimes(1);
    mocks.read.mockImplementation(() => { throw new Error('synthetic read error'); });
    await act(async () => { vi.advanceTimersByTime(60_000); });
    expect(screen.queryByText('protected-layout')).not.toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(30 * 60_000); });
    expect(mocks.backup).toHaveBeenCalledTimes(1);
    expect(mocks.ai).toHaveBeenCalledTimes(1);
  });
});
