import type { Permission } from '@/data/usersData';

export type RouteGuard = 'permission' | 'owner' | 'auth-only' | 'redirect' | 'public';

export interface AppRouteAccess {
  path: string;
  page: string;
  guard: RouteGuard;
  permission?: Permission;
  redirectTo?: string;
  note?: string;
}

/**
 * Documented access contract for every route registered in App.tsx.
 *
 * This is intentionally UI-scoped: the server has a separate API RBAC model
 * and its coverage is reported separately in the QA matrix.
 */
export const APP_ROUTE_ACCESS: readonly AppRouteAccess[] = [
  { path: '/login', page: 'تسجيل الدخول', guard: 'public', note: 'AuthRedirect sends an existing session to /.' },
  { path: '/', page: 'لوحة التحكم', guard: 'permission', permission: 'dashboard' },
  { path: '/pos', page: 'نقطة البيع', guard: 'permission', permission: 'pos' },
  { path: '/inventory', page: 'المخزون العام', guard: 'redirect', redirectTo: '/mobiles', note: 'Redirect target remains permission-guarded.' },
  { path: '/sales', page: 'سجل المبيعات', guard: 'permission', permission: 'sales' },
  { path: '/returns', page: 'المرتجعات', guard: 'permission', permission: 'returns' },
  { path: '/mobiles', page: 'الموبيلات', guard: 'permission', permission: 'mobiles' },
  { path: '/mobiles/accessories', page: 'إكسسوارات الموبيلات', guard: 'permission', permission: 'mobiles' },
  { path: '/mobiles/spare-parts', page: 'قطع غيار الموبيلات', guard: 'permission', permission: 'mobiles' },
  { path: '/computers', page: 'الكمبيوترات', guard: 'permission', permission: 'computers' },
  { path: '/computers/accessories', page: 'إكسسوارات الكمبيوتر', guard: 'permission', permission: 'computers' },
  { path: '/computers/spare-parts', page: 'قطع غيار الكمبيوتر', guard: 'permission', permission: 'computers' },
  { path: '/devices', page: 'الأجهزة', guard: 'permission', permission: 'devices' },
  { path: '/devices/accessories', page: 'إكسسوارات الأجهزة', guard: 'permission', permission: 'devices' },
  { path: '/devices/spare-parts', page: 'قطع غيار الأجهزة', guard: 'permission', permission: 'devices' },
  { path: '/cars', page: 'السيارات', guard: 'permission', permission: 'cars' },
  { path: '/cars/spare-parts', page: 'قطع غيار السيارات', guard: 'permission', permission: 'cars' },
  { path: '/cars/oils', page: 'زيوت السيارات', guard: 'permission', permission: 'cars' },
  { path: '/warehouse', page: 'المستودع', guard: 'permission', permission: 'warehouse' },
  { path: '/used-inventory', page: 'الأجهزة المستعملة', guard: 'permission', permission: 'used' },
  { path: '/stocktake', page: 'الجرد', guard: 'permission', permission: 'stocktake' },
  { path: '/maintenance', page: 'الصيانة', guard: 'permission', permission: 'maintenance' },
  { path: '/maintenance/parts', page: 'قطع الصيانة', guard: 'permission', permission: 'maintenance' },
  { path: '/installments', page: 'التقسيط', guard: 'permission', permission: 'installments' },
  { path: '/expenses', page: 'المصروفات', guard: 'permission', permission: 'expenses' },
  { path: '/damaged', page: 'الهالك', guard: 'permission', permission: 'damaged' },
  { path: '/other-revenue', page: 'أرباح أخرى', guard: 'permission', permission: 'otherRevenue' },
  { path: '/settings', page: 'الإعدادات', guard: 'permission', permission: 'settings' },
  { path: '/users', page: 'إدارة المستخدمين', guard: 'owner', note: 'OwnerGuard; independent of the users page permission.' },
  { path: '/barcodes', page: 'طباعة الباركود', guard: 'permission', permission: 'inventory' },
  { path: '/customers', page: 'العملاء', guard: 'permission', permission: 'customers' },
  { path: '/wallets', page: 'المحافظ والخزنة', guard: 'permission', permission: 'wallets' },
  { path: '/employees', page: 'الموظفون والرواتب', guard: 'permission', permission: 'employees' },
  { path: '/help', page: 'المساعدة', guard: 'auth-only', note: 'Inside ProtectedRoute; no page permission.' },
  { path: '/suppliers', page: 'الموردون', guard: 'permission', permission: 'suppliers' },
  { path: '/blacklist', page: 'القائمة السوداء', guard: 'permission', permission: 'blacklist' },
  { path: '/reminders', page: 'التذكيرات', guard: 'permission', permission: 'reminders' },
  { path: '/shift-closing', page: 'إقفال الوردية', guard: 'permission', permission: 'shiftClosing' },
  { path: '/purchase-invoices', page: 'فواتير الشراء', guard: 'permission', permission: 'purchaseInvoices' },
  { path: '/reports', page: 'التقارير', guard: 'permission', permission: 'dashboard', note: 'Shares dashboard permission.' },
  { path: '/diagnostics', page: 'التشخيص', guard: 'owner', note: 'OwnerGuard.' },
  { path: '/partners', page: 'الشركاء والموزعون', guard: 'permission', permission: 'partners' },
  { path: '/unauthorized', page: 'غير مصرح', guard: 'public' },
  { path: '*', page: 'غير موجود', guard: 'public' },
] as const;

export function routePermission(path: string): Permission {
  const route = APP_ROUTE_ACCESS.find((candidate) => candidate.path === path);
  if (!route?.permission) {
    throw new Error(`Route ${path} does not use a page permission`);
  }
  return route.permission;
}
