// ============================================================
// Monthly Reset & Archive — Data Layer
// ============================================================
// Logic:
//  • Each section (sales, maintenance, expenses, etc.) stores data normally — no data is deleted.
//  • On the configured reset day each month, the Dashboard's "current period" view resets.
//  • Past periods are stored in the archive so the user can browse history.
//  • If resetDay = 0, auto-reset is disabled (user only sees all-time totals).

export interface MonthlyResetSettings {
    resetDay: number;       // 1–31 (day of month). 0 = disabled
    lastResetDate: string;  // ISO date of the last reset e.g. "2026-02-01"
}

export interface MonthlyArchiveEntry {
    id: string;             // e.g. "2026-02"
    label: string;          // e.g. "فبراير 2026"
    periodStart: string;    // ISO date
    periodEnd: string;      // ISO date
    archivedAt: string;     // ISO timestamp
    snapshot: Record<string, unknown>; // arbitrary stats snapshot
}

import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { getAllSales } from '@/repositories/saleRepository';
import { getExpenses } from '@/data/expensesData';
import { filterActiveSales } from '@/domain/calculations/salesAnalytics';
import { STORAGE_KEYS } from '@/config';
import { toLocalDateKey } from '@/domain/dateKeys';

const RESET_SETTINGS_KEY = STORAGE_KEYS.MONTHLY_RESET_SETTINGS;
const MONTHLY_ARCHIVE_KEY = STORAGE_KEYS.MONTHLY_ARCHIVE;

// ─── Settings ───────────────────────────────────────────────

export function getMonthlyResetSettings(): MonthlyResetSettings {
    return getStorageItem<MonthlyResetSettings>(RESET_SETTINGS_KEY, { resetDay: 1, lastResetDate: '' });
}

export function saveMonthlyResetSettings(s: MonthlyResetSettings): void {
    setStorageItem(RESET_SETTINGS_KEY, s);
}

// ─── Archive ────────────────────────────────────────────────

export function getMonthlyArchive(): MonthlyArchiveEntry[] {
    return getStorageItem<MonthlyArchiveEntry[]>(MONTHLY_ARCHIVE_KEY, []);
}

function saveMonthlyArchive(entries: MonthlyArchiveEntry[]): void {
    setStorageItem(MONTHLY_ARCHIVE_KEY, entries);
}

/** Real statistics of a period (start date inclusive → now), excluding voided/returned sales. */
export interface PeriodSnapshot {
    periodStart: string;
    periodEnd: string;
    salesCount: number;
    salesTotal: number;
    salesProfit: number;
    expensesTotal: number;
    netProfit: number;
}

export function buildPeriodSnapshot(periodStart?: string): PeriodSnapshot {
    const now = new Date();
    const start = periodStart || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const end = toLocalDateKey(now);
    const sales = filterActiveSales(getAllSales()).filter(s => (s.date || '') >= start);
    const expenses = getExpenses().filter(e => (e.date || '') >= start);
    const salesTotal = Math.round(sales.reduce((acc, s) => acc + (s.total || 0), 0) * 100) / 100;
    const salesProfit = Math.round(sales.reduce((acc, s) => acc + (s.grossProfit || 0), 0) * 100) / 100;
    const expensesTotal = Math.round(expenses.reduce((acc, e) => acc + (e.amount || 0), 0) * 100) / 100;
    return {
        periodStart: start,
        periodEnd: end,
        salesCount: sales.length,
        salesTotal,
        salesProfit,
        expensesTotal,
        netProfit: Math.round((salesProfit - expensesTotal) * 100) / 100,
    };
}

/** Archive the current period stats and record the new reset date */
export function archiveCurrentPeriod(snapshot: Record<string, unknown>): void {
    const settings = getMonthlyResetSettings();
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const label = now.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long' });

    const entry: MonthlyArchiveEntry = {
        id: monthKey,
        label,
        periodStart: settings.lastResetDate || monthKey + '-01',
        periodEnd: toLocalDateKey(now),
        archivedAt: now.toISOString(),
        snapshot,
    };

    const archive = getMonthlyArchive();
    // Replace if same month already archived
    const idx = archive.findIndex(e => e.id === monthKey);
    if (idx >= 0) archive[idx] = entry; else archive.unshift(entry);
    saveMonthlyArchive(archive);

    // Update lastResetDate
    saveMonthlyResetSettings({ ...settings, lastResetDate: toLocalDateKey(now) });
}

/** Returns true if today is the configured reset day and we haven't reset yet this cycle */
export function shouldAutoReset(): boolean {
    const settings = getMonthlyResetSettings();
    if (!settings.resetDay) return false; // disabled

    const now = new Date();
    const currentDay = now.getDate();
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

    // Target day is either the setting or the last day if the month is shorter (e.g., Feb)
    const targetDay = Math.min(settings.resetDay, lastDayOfMonth);

    if (currentDay !== targetDay) return false;

    // Check if we already ran today
    if (settings.lastResetDate === toLocalDateKey(now)) return false;

    return true;
}

// ─── ALL DATA KEYS (for "Clear All Data") ───────────────────

import { hasElectronIpc, callElectronSync } from '@/lib/electronDataBridge';

export const ALL_DATA_KEYS = [
    // Inventory
    STORAGE_KEYS.MOBILES,
    STORAGE_KEYS.MOBILE_ACCESSORIES,
    STORAGE_KEYS.MOBILE_SPARE_PARTS,
    STORAGE_KEYS.DEVICES,
    STORAGE_KEYS.DEVICE_ACCESSORIES,
    STORAGE_KEYS.DEVICE_SPARE_PARTS,
    STORAGE_KEYS.COMPUTERS,
    STORAGE_KEYS.COMPUTER_ACCESSORIES,
    STORAGE_KEYS.COMPUTER_SPARE_PARTS,
    STORAGE_KEYS.CARS,
    STORAGE_KEYS.CAR_OILS,
    STORAGE_KEYS.CAR_SPARE_PARTS,
    STORAGE_KEYS.USED_DEVICES,
    STORAGE_KEYS.PRODUCTS,
    STORAGE_KEYS.CATEGORIES,
    STORAGE_KEYS.LEGACY_CATEGORIES,
    STORAGE_KEYS.BATCHES,
    STORAGE_KEYS.WAREHOUSE,
    STORAGE_KEYS.STOCK_MOVEMENTS,
    STORAGE_KEYS.STOCKTAKE,
    // Sales & operations
    STORAGE_KEYS.SALES,
    STORAGE_KEYS.SALES_LEGACY,
    STORAGE_KEYS.RETURNS,
    STORAGE_KEYS.TRANSFERS,
    STORAGE_KEYS.HELD_INVOICES,
    STORAGE_KEYS.CURRENT_CART,
    STORAGE_KEYS.INVOICE_COUNTER,
    STORAGE_KEYS.SHIFT_CLOSINGS,
    // Finance
    STORAGE_KEYS.EXPENSES,
    STORAGE_KEYS.OTHER_REVENUE,
    STORAGE_KEYS.DAMAGED,
    STORAGE_KEYS.WALLETS,
    STORAGE_KEYS.WALLET_TRANSACTIONS,
    STORAGE_KEYS.SUPPLIERS,
    STORAGE_KEYS.SUPPLIER_TRANSACTIONS,
    STORAGE_KEYS.PURCHASE_INVOICES,
    STORAGE_KEYS.EMPLOYEES,
    STORAGE_KEYS.SALARY_RECORDS,
    STORAGE_KEYS.ADVANCES,
    STORAGE_KEYS.PARTNERS,
    // Maintenance & installments
    STORAGE_KEYS.MAINTENANCE,
    STORAGE_KEYS.REPAIRS,
    STORAGE_KEYS.REPAIR_TICKETS,
    STORAGE_KEYS.REPAIR_PARTS,
    STORAGE_KEYS.INSTALLMENTS,
    // People
    STORAGE_KEYS.CUSTOMERS,
    STORAGE_KEYS.BLACKLIST,
    STORAGE_KEYS.REMINDERS,
    // Logs & archive
    STORAGE_KEYS.AUDIT_LOGS,
    STORAGE_KEYS.AI_NOTIFICATIONS,
    STORAGE_KEYS.AI_NOTIFICATIONS_META,
    MONTHLY_ARCHIVE_KEY,
    RESET_SETTINGS_KEY,
];

/** Keys that must survive «مسح كل البيانات» (accounts, app configuration, device identity). */
export const KEPT_ON_CLEAR: string[] = [
    STORAGE_KEYS.USERS,
    STORAGE_KEYS.AUTH_USER,
    STORAGE_KEYS.AUTH_TOKEN,
    STORAGE_KEYS.RECOVERY_CODE,
    STORAGE_KEYS.DEFAULT_OWNER_PASSWORD,
    STORAGE_KEYS.PASSWORDS_MIGRATED,
    STORAGE_KEYS.APP_SETTINGS,
    STORAGE_KEYS.THEME,
    STORAGE_KEYS.LANGUAGE,
    STORAGE_KEYS.FONT_SIZE,
    STORAGE_KEYS.INVOICE_SETTINGS,
    STORAGE_KEYS.NOTIFICATIONS_SETTINGS,
    STORAGE_KEYS.TRANSFER_SETTINGS,
    STORAGE_KEYS.BACKUP_SETTINGS,
    STORAGE_KEYS.MACHINE_ID,
    STORAGE_KEYS.MIGRATION_V1,
    STORAGE_KEYS.MIGRATION_V2,
    STORAGE_KEYS.MIGRATION_BATCHES_DONE,
    STORAGE_KEYS.MIGRATION_USED_MERGE_DONE,
];

export function clearAllData(): void {
    if (hasElectronIpc()) {
        try {
            callElectronSync('db:factory-reset', null);
        } catch (e) {
            console.error('Failed to factory reset DB:', e);
        }
    }
    ALL_DATA_KEYS.forEach(key => localStorage.removeItem(key));
    // Safety sweep: any remaining business key (gx_*) that is not explicitly kept.
    // Guards against keys added later without updating ALL_DATA_KEYS.
    const remaining: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) remaining.push(key);
    }
    remaining
        .filter(key => key.startsWith('gx_') && !KEPT_ON_CLEAR.includes(key))
        .forEach(key => localStorage.removeItem(key));
    localStorage.removeItem('__stock_alerts_read');
    // Keep app_settings (company name etc.) and user accounts intact
}
