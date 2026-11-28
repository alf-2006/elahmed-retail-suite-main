// ============================================================
// MCP Server — Data Loader
// يقرأ ملف الباك أب JSON ويوفر البيانات للأدوات
// ============================================================

import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { join, resolve } from 'path';

// ─── Storage Keys (mirrored from frontend config) ───────────
const STORAGE_KEYS = {
    USERS: 'gx_users',
    MOBILES: 'gx_mobiles_v2',
    MOBILE_ACCESSORIES: 'gx_mobile_accessories',
    DEVICES: 'gx_devices_v2',
    DEVICE_ACCESSORIES: 'gx_device_accessories',
    COMPUTERS: 'gx_computers_v2',
    COMPUTER_ACCESSORIES: 'gx_computer_accessories',
    USED_DEVICES: 'gx_used_devices',
    CARS: 'gx_cars',
    WAREHOUSE: 'gx_warehouse',
    BATCHES: 'gx_product_batches_v1',
    CATEGORIES: 'gx_categories_v1',
    PRODUCTS: 'elahmed-products',
    SALES_LEGACY: 'elahmed_sales',
    AUDIT_LOGS: 'elahmed_audit_logs',
    INVOICE_COUNTER: 'gx_invoice_counter',
    RETURNS: 'gx_returns_v2',
    EXPENSES: 'gx_expenses',
    OTHER_REVENUE: 'gx_other_revenue',
    INSTALLMENTS: 'gx_installments_v2',
    WALLETS: 'gx_wallets',
    WALLET_TRANSACTIONS: 'gx_wallet_transactions',
    CUSTOMERS: 'gx_customers',
    EMPLOYEES: 'gx_employees',
    SALARY_RECORDS: 'gx_salary_records',
    ADVANCES: 'gx_advances',
    DAMAGED_ITEMS: 'gx_damaged_items',
    MAINTENANCE: 'gx_maintenance_v2',
    BLACKLIST: 'gx_blacklist',
    REMINDERS: 'gx_reminders',
    SHIFT_CLOSINGS: 'gx_shift_closings',
    SUPPLIERS: 'gx_suppliers',
    SUPPLIER_TRANSACTIONS: 'gx_supplier_transactions',
    PURCHASE_INVOICES: 'gx_purchase_invoices',
    APP_SETTINGS: 'app_settings',
} as const;

// ─── Raw backup data store ──────────────────────────────────
let backupData: Record<string, string> = {};
let dataLoaded = false;

/**
 * Find the most recent backup file in a directory
 */
function findLatestBackup(dir: string): string | null {
    if (!existsSync(dir)) return null;
    const files = readdirSync(dir)
        .filter(f => f.endsWith('.json') && (f.includes('Backup') || f.includes('backup')))
        .map(f => ({
            name: f,
            path: join(dir, f),
            mtime: statSync(join(dir, f)).mtimeMs,
        }))
        .sort((a, b) => b.mtime - a.mtime);
    return files.length > 0 ? files[0].path : null;
}

/**
 * Load backup data from a JSON file
 */
export function loadBackupFile(filePath?: string): { success: boolean; path: string; error?: string } {
    // Priority: explicit path > env var > auto-detect in project
    const resolvedPath = filePath
        || process.env.BACKUP_FILE_PATH
        || findLatestBackup(process.env.BACKUP_DIR || '.')
        || findLatestBackup(resolve('..'));

    if (!resolvedPath) {
        return {
            success: false,
            path: '',
            error: 'لا يوجد ملف باك أب. قم بتصدير نسخة احتياطية من التطبيق أو حدد المسار عبر BACKUP_FILE_PATH',
        };
    }

    try {
        const raw = readFileSync(resolvedPath, 'utf-8');
        const parsed = JSON.parse(raw);

        if (typeof parsed !== 'object' || parsed === null) {
            return { success: false, path: resolvedPath, error: 'ملف الباك أب فارغ أو غير صالح' };
        }

        backupData = parsed;
        dataLoaded = true;
        return { success: true, path: resolvedPath };
    } catch (err) {
        return { success: false, path: resolvedPath, error: err instanceof Error ? err.message : String(err) };
    }
}

// ─── Generic getter ─────────────────────────────────────────
function getData<T>(key: string, fallback: T): T {
    if (!dataLoaded) return fallback;
    const raw = backupData[key];
    if (!raw) return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

// ─── Public Data Accessors ──────────────────────────────────

export function isLoaded(): boolean { return dataLoaded; }

/** Generic shape of a record stored in the backup JSON (indexable, with common fields typed). */
export type StoredItem = Partial<{
    id: string;
    productId: string;
    date: string;
    createdAt: string;
    voidedAt: string;
    invoiceNumber: string;
    name: string;
    barcode: string;
    brand: string;
    model: string;
    category: string;
    quantity: number;
    remainingQty: number;
    newCostPrice: number;
    costPrice: number;
    purchasePrice: number;
    salePrice: number;
    sellingPrice: number;
    price: number;
    total: number;
    cost: number;
    amount: number;
    items: Array<{ productId?: string } & Record<string, unknown>>;
    totalCost: number;
    totalSale: number;
    totalRefund: number;
    refund: number;
    netProfit: number;
    totalLoss: number;
    remaining: number;
    serialNumber: string;
    image: string;
}> & Record<string, unknown>;

export function getUsers(): StoredItem[] { return getData(STORAGE_KEYS.USERS, []); }
export function getMobiles(): StoredItem[] { return getData(STORAGE_KEYS.MOBILES, []); }
export function getMobileAccessories(): StoredItem[] { return getData(STORAGE_KEYS.MOBILE_ACCESSORIES, []); }
export function getDevices(): StoredItem[] { return getData(STORAGE_KEYS.DEVICES, []); }
export function getDeviceAccessories(): StoredItem[] { return getData(STORAGE_KEYS.DEVICE_ACCESSORIES, []); }
export function getComputers(): StoredItem[] { return getData(STORAGE_KEYS.COMPUTERS, []); }
export function getComputerAccessories(): StoredItem[] { return getData(STORAGE_KEYS.COMPUTER_ACCESSORIES, []); }
export function getUsedDevices(): StoredItem[] { return getData(STORAGE_KEYS.USED_DEVICES, []); }
export function getCars(): StoredItem[] { return getData(STORAGE_KEYS.CARS, []); }
export function getWarehouse(): StoredItem[] { return getData(STORAGE_KEYS.WAREHOUSE, []); }
export function getBatches(): StoredItem[] { return getData(STORAGE_KEYS.BATCHES, []); }
export function getCategories(): StoredItem[] { return getData(STORAGE_KEYS.CATEGORIES, []); }
export function getLegacyProducts(): StoredItem[] { return getData(STORAGE_KEYS.PRODUCTS, []); }
export function getSales(): StoredItem[] { return getData(STORAGE_KEYS.SALES_LEGACY, []); }
export function getReturns(): StoredItem[] { return getData(STORAGE_KEYS.RETURNS, []); }
export function getExpenses(): StoredItem[] { return getData(STORAGE_KEYS.EXPENSES, []); }
export function getOtherRevenue(): StoredItem[] { return getData(STORAGE_KEYS.OTHER_REVENUE, []); }
export function getInstallments(): StoredItem[] { return getData(STORAGE_KEYS.INSTALLMENTS, []); }
export function getWallets(): StoredItem[] { return getData(STORAGE_KEYS.WALLETS, []); }
export function getWalletTransactions(): StoredItem[] { return getData(STORAGE_KEYS.WALLET_TRANSACTIONS, []); }
export function getCustomers(): StoredItem[] { return getData(STORAGE_KEYS.CUSTOMERS, []); }
export function getEmployees(): StoredItem[] { return getData(STORAGE_KEYS.EMPLOYEES, []); }
export function getSalaryRecords(): StoredItem[] { return getData(STORAGE_KEYS.SALARY_RECORDS, []); }
export function getAdvances(): StoredItem[] { return getData(STORAGE_KEYS.ADVANCES, []); }
export function getDamagedItems(): StoredItem[] { return getData(STORAGE_KEYS.DAMAGED_ITEMS, []); }
export function getMaintenance(): StoredItem[] { return getData(STORAGE_KEYS.MAINTENANCE, []); }
export function getBlacklist(): StoredItem[] { return getData(STORAGE_KEYS.BLACKLIST, []); }
export function getReminders(): StoredItem[] { return getData(STORAGE_KEYS.REMINDERS, []); }
export function getShiftClosings(): StoredItem[] { return getData(STORAGE_KEYS.SHIFT_CLOSINGS, []); }
export function getSuppliers(): StoredItem[] { return getData(STORAGE_KEYS.SUPPLIERS, []); }
export function getSupplierTransactions(): StoredItem[] { return getData(STORAGE_KEYS.SUPPLIER_TRANSACTIONS, []); }
export function getPurchaseInvoices(): StoredItem[] { return getData(STORAGE_KEYS.PURCHASE_INVOICES, []); }
export function getAuditLogs(): StoredItem[] { return getData(STORAGE_KEYS.AUDIT_LOGS, []); }
export function getAppSettings(): Record<string, unknown> { return getData(STORAGE_KEYS.APP_SETTINGS, {}); }

// ─── Composite Helpers ──────────────────────────────────────

/** Get ALL products merged from all inventory sections */
export function getAllProducts(): Array<StoredItem & { _source: string }> {
    return [
        ...getMobiles().map(p => ({ ...p, _source: 'mobile' })),
        ...getMobileAccessories().map(p => ({ ...p, _source: 'mobile_accessory' })),
        ...getDevices().map(p => ({ ...p, _source: 'device' })),
        ...getDeviceAccessories().map(p => ({ ...p, _source: 'device_accessory' })),
        ...getComputers().map(p => ({ ...p, _source: 'computer' })),
        ...getComputerAccessories().map(p => ({ ...p, _source: 'computer_accessory' })),
        ...getUsedDevices().map(p => ({ ...p, _source: 'used_device' })),
        ...getCars().map(p => ({ ...p, _source: 'car' })),
        ...getWarehouse().map(p => ({ ...p, _source: 'warehouse' })),
    ];
}

/** Get total inventory value (cost-based) */
export function getInventoryValue(): number {
    const products = getAllProducts();
    return products.reduce((sum, p) => {
        const cost = p.newCostPrice || p.costPrice || p.purchasePrice || 0;
        const qty = p.quantity || p.remainingQty || 1;
        return sum + cost * qty;
    }, 0);
}

/** Get total inventory count */
export function getTotalProductCount(): number {
    return getAllProducts().length;
}

/** Get total stock units */
export function getTotalStockUnits(): number {
    return getAllProducts().reduce((sum, p) => sum + (p.quantity || p.remainingQty || 0), 0);
}

/** Get all available storage keys in the backup */
export function getBackupKeys(): string[] {
    return Object.keys(backupData);
}

/** Get raw value for any key */
export function getRawData(key: string): unknown {
    const raw = backupData[key];
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return raw; }
}
