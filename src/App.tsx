import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from "react-router-dom";
import LicenseGate from "@/components/license/LicenseGate";
import { useEffect, lazy, Suspense } from 'react';
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { executeAutoBackupIfDue } from '@/data/backupData';
import { preloadDashboardData } from '@/hooks/useFastData';
import { migrateLegacyDataToBatches } from '@/data/migrations/batchMigration';
import { migrateUsedMerge } from "@/data/migrations/migrationUsedMerge";
import { migrateBarcodes } from '@/data/migrations/barcodeCleanup';
// Registers the machine-id provider consumed by domain audit entries.
import '@/data/machineId';
import { migrateRepairTicketParts, syncRepairsToLegacy } from "@/data/repairsData";
import { runAiNotificationsAnalysis } from '@/services/aiNotificationsService';
// NEW: import storage migration
import { runStorageMigrations } from '@/lib/storageMigration';
import { LocalStorageSizeMonitor } from '@/components/LocalStorageSizeMonitor';
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { UserActivityProvider } from "@/contexts/UserActivityContext";
import { SettingsProvider } from "@/contexts/SettingsContext";
import { SessionCartProvider } from "@/contexts/CartContext";
import { ConfirmProvider } from "@/components/ConfirmDialog";
import { AuthRedirect, OwnerGuard, PermGuard, ProtectedRoute } from '@/components/auth/RouteGuards';
import { routePermission } from '@/rbac/routeAccess';
import MainLayout from "@/layouts/MainLayout";
import LoginPage from "@/pages/LoginPage";
import NotFound from "./pages/NotFound";
import DemoPage from '@/demo/DemoPage';
import { isSafeDemoLocation } from '@/demo/demoRoute';
// UnauthorizedPage is a tiny error screen — direct import so PermGuard
// never triggers a Suspense boundary when redirecting unauthorized users.
import UnauthorizedPage from '@/pages/UnauthorizedPage';
const PartnersPage = lazy(() => import("@/pages/PartnersPage"));

// Lazy load all pages for code splitting
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const POS = lazy(() => import("@/pages/POS"));
const Sales = lazy(() => import("@/pages/Sales"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const ReturnsPage = lazy(() => import("@/pages/ReturnsPage"));
const MobilesInventory = lazy(() => import("@/pages/MobilesInventory"));
const ComputersInventory = lazy(() => import("@/pages/ComputersInventory"));
const DevicesInventory = lazy(() => import("@/pages/DevicesInventory"));
const Maintenance = lazy(() => import("@/pages/Maintenance"));
const RepairPartsPage = lazy(() => import("@/pages/RepairPartsPage"));
const UsedInventory = lazy(() => import("@/pages/UsedInventory"));
const StocktakePage = lazy(() => import("@/pages/StocktakePage"));

const Installments = lazy(() => import("@/pages/Installments"));
const Expenses = lazy(() => import("@/pages/Expenses"));
const UsersManagement = lazy(() => import("@/pages/UsersManagement"));

const DamagedItemsPage = lazy(() => import("@/pages/DamagedItemsPage"));
const CarsInventory = lazy(() => import("@/pages/CarsInventory"));
const WarehousePage = lazy(() => import("@/pages/WarehousePage"));
const OtherRevenuePage = lazy(() => import("@/pages/OtherRevenuePage"));
const CustomersPage = lazy(() => import("@/pages/CustomersPage"));
const WalletsPage = lazy(() => import("@/pages/WalletsPage"));
const EmployeesPage = lazy(() => import("@/pages/EmployeesPage"));
const HelpPage = lazy(() => import("@/pages/HelpPage"));

const SuppliersPage = lazy(() => import("@/pages/SuppliersPage"));
const BlacklistPage = lazy(() => import("@/pages/BlacklistPage"));
const RemindersPage = lazy(() => import("@/pages/RemindersPage"));
const ShiftClosingPage = lazy(() => import("@/pages/ShiftClosingPage"));
const PurchaseInvoicesPage = lazy(() => import("@/pages/PurchaseInvoicesPage"));
const ReportsPage = lazy(() => import("@/pages/ReportsPage"));
const DiagnosticsPage = lazy(() => import("@/pages/DiagnosticsPage"));
const CarSparePartsPage = lazy(() => import("@/pages/CarSparePartsPage"));
const CarOilsPage = lazy(() => import("@/pages/CarOilsPage"));
const MobileAccessoriesPage = lazy(() => import("@/pages/MobileAccessoriesPage"));
const MobileSparePartsPage = lazy(() => import("@/pages/MobileSparePartsPage"));
const ComputerAccessoriesPage = lazy(() => import("@/pages/ComputerAccessoriesPage"));
const ComputerSparePartsPage = lazy(() => import("@/pages/ComputerSparePartsPage"));
const DeviceAccessoriesPage = lazy(() => import("@/pages/DeviceAccessoriesPage"));
const DeviceSparePartsPage = lazy(() => import("@/pages/DeviceSparePartsPage"));

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
    </div>
  );
}

function AutoBackupRunner(): React.ReactElement | null {
  const { isAuthenticated } = useAuth();
  useEffect(() => {
    if (!isAuthenticated) return;
    preloadDashboardData();
    executeAutoBackupIfDue();
    const interval = setInterval(() => { executeAutoBackupIfDue(); }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);
  return null;
}

function DataMigrationRunner(): React.ReactElement | null {
  const { isAuthenticated } = useAuth();
  useEffect(() => {
    if (!isAuthenticated) return;

    // NEW: run storage key migration first (elahmed_* → gx_*)
    try { runStorageMigrations(); } catch (e) { console.error(e); }

    try { migrateLegacyDataToBatches(); } catch (e) { console.error(e); }
    try { migrateUsedMerge(); } catch (e) { console.error(e); }
    try { migrateRepairTicketParts(); } catch (e) { console.error(e); }
    try { syncRepairsToLegacy(); } catch (e) { console.error(e); }
    try { migrateBarcodes(); } catch (e) { console.error(e); }
  }, [isAuthenticated]);
  return null;
}

function AiNotificationsRunner(): React.ReactElement | null {
  const { isAuthenticated } = useAuth();
  useEffect(() => {
    if (!isAuthenticated) return;
    const run = () => { runAiNotificationsAnalysis().catch(console.error); };
    run();
    const interval = setInterval(run, 30 * 60 * 1000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);
  return null;
}

const BarcodePrintPage = lazy(() => import("@/pages/BarcodePrintPage"));
const AppRoutes = () => (
  <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route path="/login" element={<AuthRedirect><LoginPage /></AuthRedirect>} />
      <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
        <Route path="/" element={<PermGuard perm={routePermission('/')}><Dashboard /></PermGuard>} />
        <Route path="/pos" element={<PermGuard perm={routePermission('/pos')}><POS /></PermGuard>} />
        <Route path="/inventory" element={<Navigate to="/mobiles" replace />} />
        <Route path="/sales" element={<PermGuard perm={routePermission('/sales')}><Sales /></PermGuard>} />
        <Route path="/returns" element={<PermGuard perm={routePermission('/returns')}><ReturnsPage /></PermGuard>} />
        <Route path="/mobiles" element={<PermGuard perm={routePermission('/mobiles')}><MobilesInventory /></PermGuard>} />
        <Route path="/mobiles/accessories" element={<PermGuard perm={routePermission('/mobiles/accessories')}><MobileAccessoriesPage /></PermGuard>} />
        <Route path="/mobiles/spare-parts" element={<PermGuard perm={routePermission('/mobiles/spare-parts')}><MobileSparePartsPage /></PermGuard>} />
        <Route path="/computers" element={<PermGuard perm={routePermission('/computers')}><ComputersInventory /></PermGuard>} />
        <Route path="/computers/accessories" element={<PermGuard perm={routePermission('/computers/accessories')}><ComputerAccessoriesPage /></PermGuard>} />
        <Route path="/computers/spare-parts" element={<PermGuard perm={routePermission('/computers/spare-parts')}><ComputerSparePartsPage /></PermGuard>} />
        <Route path="/devices" element={<PermGuard perm={routePermission('/devices')}><DevicesInventory /></PermGuard>} />
        <Route path="/devices/accessories" element={<PermGuard perm={routePermission('/devices/accessories')}><DeviceAccessoriesPage /></PermGuard>} />
        <Route path="/devices/spare-parts" element={<PermGuard perm={routePermission('/devices/spare-parts')}><DeviceSparePartsPage /></PermGuard>} />
        <Route path="/cars" element={<PermGuard perm={routePermission('/cars')}><CarsInventory /></PermGuard>} />
        <Route path="/cars/spare-parts" element={<PermGuard perm={routePermission('/cars/spare-parts')}><CarSparePartsPage /></PermGuard>} />
        <Route path="/cars/oils" element={<PermGuard perm={routePermission('/cars/oils')}><CarOilsPage /></PermGuard>} />
        <Route path="/warehouse" element={<PermGuard perm={routePermission('/warehouse')}><WarehousePage /></PermGuard>} />
        <Route path="/used-inventory" element={<PermGuard perm={routePermission('/used-inventory')}><UsedInventory /></PermGuard>} />
        <Route path="/stocktake" element={<PermGuard perm={routePermission('/stocktake')}><StocktakePage /></PermGuard>} />

        <Route path="/maintenance" element={<PermGuard perm={routePermission('/maintenance')}><Maintenance /></PermGuard>} />
        <Route path="/maintenance/parts" element={<PermGuard perm={routePermission('/maintenance/parts')}><RepairPartsPage /></PermGuard>} />

        <Route path="/installments" element={<PermGuard perm={routePermission('/installments')}><Installments /></PermGuard>} />
        <Route path="/expenses" element={<PermGuard perm={routePermission('/expenses')}><Expenses /></PermGuard>} />
        <Route path="/damaged" element={<PermGuard perm={routePermission('/damaged')}><DamagedItemsPage /></PermGuard>} />
        <Route path="/other-revenue" element={<PermGuard perm={routePermission('/other-revenue')}><OtherRevenuePage /></PermGuard>} />
        <Route path="/settings" element={<PermGuard perm={routePermission('/settings')}><SettingsPage /></PermGuard>} />
        <Route path="/users" element={<OwnerGuard><UsersManagement /></OwnerGuard>} />
        <Route path="/barcodes" element={<PermGuard perm={routePermission('/barcodes')}><BarcodePrintPage /></PermGuard>} />
        <Route path="/customers" element={<PermGuard perm={routePermission('/customers')}><CustomersPage /></PermGuard>} />
        <Route path="/wallets" element={<PermGuard perm={routePermission('/wallets')}><WalletsPage /></PermGuard>} />
        <Route path="/employees" element={<PermGuard perm={routePermission('/employees')}><EmployeesPage /></PermGuard>} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/suppliers" element={<PermGuard perm={routePermission('/suppliers')}><SuppliersPage /></PermGuard>} />
        <Route path="/blacklist" element={<PermGuard perm={routePermission('/blacklist')}><BlacklistPage /></PermGuard>} />
        <Route path="/reminders" element={<PermGuard perm={routePermission('/reminders')}><RemindersPage /></PermGuard>} />
        <Route path="/shift-closing" element={<PermGuard perm={routePermission('/shift-closing')}><ShiftClosingPage /></PermGuard>} />
        <Route path="/purchase-invoices" element={<PermGuard perm={routePermission('/purchase-invoices')}><PurchaseInvoicesPage /></PermGuard>} />
        <Route path="/reports" element={<PermGuard perm={routePermission('/reports')}><ReportsPage /></PermGuard>} />
        <Route path="/diagnostics" element={<OwnerGuard><DiagnosticsPage /></OwnerGuard>} />
        <Route path="/partners" element={<PermGuard perm={routePermission('/partners')}><PartnersPage /></PermGuard>} />

      </Route>
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  </Suspense>
);

const AppRouter = typeof window !== 'undefined' && window.location.protocol === 'file:'
  ? HashRouter
  : BrowserRouter;

const isSafeDemoRoute = typeof window !== 'undefined'
  && isSafeDemoLocation(window.location);

const App = () => {
  // Keep the demo outside every live-shop provider. This prevents auth, migrations,
  // backups, counters, and local persistence from even mounting for /demo.
  if (isSafeDemoRoute) return <DemoPage />;

  return (
    <ErrorBoundary>
      <SettingsProvider>
        <ThemeProvider>
          <LanguageProvider>
            <AuthProvider>
              <UserActivityProvider>
                <SessionCartProvider>
                  <ConfirmProvider>
                    <TooltipProvider>
                      <Toaster />
                      <Sonner />
                      {/* React Router 7 enables v7_startTransition and v7_relativeSplatPath by default. */}
                      <AppRouter>
                        <AutoBackupRunner />
                        <DataMigrationRunner />
                        <AiNotificationsRunner />
                        <LocalStorageSizeMonitor />
                        <LicenseGate>
                          <AppRoutes />
                        </LicenseGate>
                      </AppRouter>
                    </TooltipProvider>
                  </ConfirmProvider>
                </SessionCartProvider>
              </UserActivityProvider>
            </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </SettingsProvider>
    </ErrorBoundary>
  );
};

export default App;
