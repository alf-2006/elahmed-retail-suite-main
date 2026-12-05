// ============================================================
// Backup & Restore — Data Layer
// ============================================================

export interface BackupSettings {
    autoBackupEnabled: boolean;
    intervalHours: number; // e.g. 1, 6, 12, 24
    lastBackupDate: string | null;
}

const BACKUP_SETTINGS_KEY = 'gx_backup_settings';

import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { STORAGE_KEYS } from '@/config';
import { PURCHASE_RETURN_BACKUP_FIELD, readPurchaseReturnBackup, restorePurchaseReturnBackup } from '@/lib/purchaseReturnBackupBridge';
import { PURCHASE_RETURN_JOURNAL, purchaseReturnStorageRaw, purchaseReturnStorageKeys } from '@/lib/purchaseReturnStorage';
import { toast } from 'sonner';

export function getBackupSettings(): BackupSettings {
    return getStorageItem<BackupSettings>(BACKUP_SETTINGS_KEY, { autoBackupEnabled: false, intervalHours: 12, lastBackupDate: null });
}

export function saveBackupSettings(s: BackupSettings): void {
    setStorageItem(BACKUP_SETTINGS_KEY, s);
}

// ─── Core Backup Generation & Restoring ──────────────────────

/** Extracts all relevant app data from localStorage into a JSON string */
/**
 * مفاتيح لا تُصدَّر أبداً في أي نسخة احتياطية:
 * كود الاسترداد الماستر، كلمة مرور المالك الافتراضية، توكن الجلسة، وبيانات
 * الجلسة الحالية. وجودها في ملف يُرسل عبر واتساب/إيميل = اختراق كامل للحساب.
 */
const SENSITIVE_EXPORT_KEYS = new Set<string>([
    'gx_recovery_code_v1',
    'gx_default_owner_password',
    'gx_auth_token',
    'gx_auth_user',
    'gx_session_version',
    'gx_session_ts',
]);
export function generateBackupData(): string {
    const data: Record<string, string> = {};
    for (const key of purchaseReturnStorageKeys()) {
        if (
            key
            && (key.startsWith('gx_') || key.startsWith('elahmed') || key === 'categories' || key === 'app_settings')
            && key !== PURCHASE_RETURN_JOURNAL
            && !SENSITIVE_EXPORT_KEYS.has(key)
        ) {
            data[key] = purchaseReturnStorageRaw(key)!;
        }
    }
    const purchaseReturnData = readPurchaseReturnBackup();
    if (purchaseReturnData) data[PURCHASE_RETURN_BACKUP_FIELD] = JSON.stringify(purchaseReturnData);
    return JSON.stringify(data);
}

/** Restores JSON string into localStorage — supports BOTH native-dump format AND structured backup format */
type FileSystemPermissionMode = 'read' | 'readwrite';
interface FileSystemPermissionOptions {
    mode?: FileSystemPermissionMode;
}
interface PermissionCapableDirectoryHandle {
    queryPermission(options?: FileSystemPermissionOptions): Promise<PermissionState>;
    requestPermission(options?: FileSystemPermissionOptions): Promise<PermissionState>;
}

/** مفاتيح البيانات الأساسية اللي لازم تكون قيمها JSON سليم (مصفوفة/كائن) عند الاستعادة */
const CORE_DATA_STORAGE_KEYS: readonly string[] = [
    STORAGE_KEYS.USERS, STORAGE_KEYS.MOBILES, STORAGE_KEYS.DEVICES, STORAGE_KEYS.COMPUTERS,
    STORAGE_KEYS.CARS, STORAGE_KEYS.CAR_OILS, STORAGE_KEYS.CAR_SPARE_PARTS, STORAGE_KEYS.USED_DEVICES,
    STORAGE_KEYS.CATEGORIES, STORAGE_KEYS.BATCHES, STORAGE_KEYS.WAREHOUSE,
    STORAGE_KEYS.MOBILE_ACCESSORIES, STORAGE_KEYS.COMPUTER_ACCESSORIES, STORAGE_KEYS.DEVICE_ACCESSORIES,
    STORAGE_KEYS.MOBILE_SPARE_PARTS, STORAGE_KEYS.COMPUTER_SPARE_PARTS, STORAGE_KEYS.DEVICE_SPARE_PARTS,
    STORAGE_KEYS.PRODUCTS, STORAGE_KEYS.SALES, STORAGE_KEYS.SALES_LEGACY, STORAGE_KEYS.RETURNS,
    STORAGE_KEYS.TRANSFERS, STORAGE_KEYS.HELD_INVOICES, STORAGE_KEYS.CURRENT_CART,
    STORAGE_KEYS.EXPENSES, STORAGE_KEYS.OTHER_REVENUE, STORAGE_KEYS.DAMAGED,
    STORAGE_KEYS.WALLETS, STORAGE_KEYS.WALLET_TRANSACTIONS, STORAGE_KEYS.MAINTENANCE,
    STORAGE_KEYS.INSTALLMENTS, STORAGE_KEYS.REPAIRS, STORAGE_KEYS.REPAIR_TICKETS,
    STORAGE_KEYS.REPAIR_PARTS, STORAGE_KEYS.REPAIR_TICKET_PARTS, STORAGE_KEYS.CUSTOMERS, STORAGE_KEYS.CUSTOMER_DEBTS,
    STORAGE_KEYS.SUPPLIERS, STORAGE_KEYS.SUPPLIER_TRANSACTIONS, STORAGE_KEYS.EMPLOYEES,
    STORAGE_KEYS.SALARY_RECORDS, STORAGE_KEYS.ADVANCES, STORAGE_KEYS.PARTNERS,
    STORAGE_KEYS.BLACKLIST, STORAGE_KEYS.REMINDERS, STORAGE_KEYS.SHIFT_CLOSINGS,
    STORAGE_KEYS.PURCHASE_INVOICES, STORAGE_KEYS.PURCHASE_RETURNS, STORAGE_KEYS.STOCK_MOVEMENTS, STORAGE_KEYS.AUDIT_LOGS,
    STORAGE_KEYS.STOCKTAKE, STORAGE_KEYS.APP_SETTINGS,
];

/**
 * Writes a restore plan to localStorage as one all-or-nothing operation.
 * A QuotaExceededError halfway through used to leave the shop with half of
 * the old data deleted and half of the new data written — unrecoverable.
 * On any write failure the previous snapshot is put back untouched.
 */
function applyRestoreAtomically(
    entries: Array<[string, string]>,
    options?: { preserveUnlisted?: boolean },
): boolean {
    const snapshot = new Map<string, string>();
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && isRestorableKey(key)) snapshot.set(key, localStorage.getItem(key) ?? '');
    }

    const rollback = () => {
        let failures = 0;
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && isRestorableKey(key)) {
                try { localStorage.removeItem(key); } catch { failures++; }
            }
        }
        snapshot.forEach((value, key) => {
            try { localStorage.setItem(key, value); } catch { failures++; }
        });
        return failures === 0;
    };

    try {
        if (!options?.preserveUnlisted) {
            for (let i = localStorage.length - 1; i >= 0; i--) {
                const key = localStorage.key(i);
                if (key && isRestorableKey(key)) localStorage.removeItem(key);
            }
        }
        for (const [key, value] of entries) localStorage.setItem(key, value);
        return true;
    } catch (err) {
        console.error('[restore] write failed — rolling back to previous data:', err);
        try {
            if (!rollback()) {
                console.error('[restore] rollback partially failed — some keys could not be restored (storage full)');
            }
        } catch (rollbackErr) {
            console.error('[restore] rollback failed:', rollbackErr);
        }
        return false;
    }
}

export function restoreBackupData(jsonString: string): boolean {
    try {
        const parsed = JSON.parse(jsonString) as unknown;
        if (typeof parsed !== 'object' || parsed === null) return false;
        const parsedRecord = parsed as Record<string, unknown>;
        if (parsedRecord[PURCHASE_RETURN_BACKUP_FIELD]) {
            const value = parsedRecord[PURCHASE_RETURN_BACKUP_FIELD];
            return restorePurchaseReturnBackup(typeof value === 'string' ? JSON.parse(value) : value);
        }

        // ── Manifest-based format (produced by createBackup/fullBackup) ──
        // Shape: { manifest, users, sales, inventory: { MOBILES: [...] }, settings: { APP_SETTINGS: {...} } }
        if (typeof parsedRecord.manifest === 'object' && parsedRecord.manifest !== null) {
            return importManifestBackup(parsedRecord);
        }

        // ── Detect format ─────────────────────────────────────────
        // Native format: all values are strings (raw localStorage dump)
        // Structured format: values are arrays or objects (user-friendly JSON)
        const isNativeFormat = Object.values(parsedRecord).every(v => typeof v === 'string');

        if (isNativeFormat) {
            // ── Native localStorage dump ──────────────────────────
            // Validate first: a file with no restorable keys (e.g. {"foo":"bar"})
            // must never wipe the current data.
            const entries = Object.entries(parsedRecord).filter(([key]) =>
                (key.startsWith('gx_') || key.startsWith('elahmed') || key === 'categories' || key === 'app_settings')
                && isRestorableKey(key)
            ) as Array<[string, string]>;
            if (entries.length === 0) return false;
            // ملف فيه مفاتيح صحيحة لكن قيمها مش JSON سليم (مثلاً {"gx_users":"garbage"})
            // ماينفعش يمسح البيانات الحالية ويقول نجحت الاستعادة.
            const coreKeys = new Set<string>(CORE_DATA_STORAGE_KEYS);
            for (const [key, value] of entries) {
                if (!coreKeys.has(key)) continue;
                let parsedValue: unknown;
                try {
                    parsedValue = JSON.parse(String(value));
                } catch {
                    return false;
                }
                if (parsedValue === null || typeof parsedValue !== 'object') return false;
            }
            return applyRestoreAtomically(entries.map(([key, value]) => [key, String(value)]));
        }

        // ── Structured/Legacy format — map fields to localStorage keys ──
        return importStructuredBackup(parsedRecord);

    } catch {
        return false;
    }
}

/** Keys that must survive a restore (active login session + app/backup preferences) */
const PRESERVED_KEYS: readonly string[] = [
    STORAGE_KEYS.APP_SETTINGS,
    BACKUP_SETTINGS_KEY,
    STORAGE_KEYS.AUTH_USER,
    STORAGE_KEYS.AUTH_TOKEN,
    // Session binding (AuthContext): clearing it invalidates the current login
    'gx_session_version',
    'gx_session_ts',
    // Local owner recovery code — keep the machine's own code to avoid lockout
    'gx_recovery_code_v1',
];

function isRestorableKey(key: string): boolean {
    return (key.startsWith('gx_') || key.startsWith('elahmed') || key === 'categories' || key === 'app_settings')
        && !PRESERVED_KEYS.includes(key);
}

/** Native dumps have no manifest: refuse a missing current section in the full-restore UI. */
export function isIncompleteNativeBackup(parsed: unknown): boolean {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const record = parsed as Record<string, unknown>;
    if (!Object.values(record).every(value => typeof value === 'string')) return false;
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && isRestorableKey(key) && !SENSITIVE_EXPORT_KEYS.has(key)
            && !Object.prototype.hasOwnProperty.call(record, key)) return true;
    }
    return false;
}

/**
 * Restores the manifest-based backup format (see `createBackup` in lib/backupRestore.ts).
 * Maps raw key names (USERS, MOBILES, WALLETS…) back to their real versioned storage keys.
 */
export function importManifestBackup(data: Record<string, unknown>): boolean {
    try {
        // A manifest is a typed backup envelope, not an arbitrary JSON object.
        // Reject a declared section with the wrong shape before collecting any
        // entries; silently skipping it could turn a full restore into a
        // misleading partial restore and leave business keys inconsistent.
        for (const keyName of ['users', 'sales', 'returns'] as const) {
            if (data[keyName] !== undefined && !Array.isArray(data[keyName])) return false;
        }
        if (data.invoice_counter !== undefined
            && (typeof data.invoice_counter !== 'string' && typeof data.invoice_counter !== 'number')) {
            return false;
        }
        if (data.inventory !== undefined
            && (typeof data.inventory !== 'object' || data.inventory === null || Array.isArray(data.inventory))) {
            return false;
        }
        if (data.settings !== undefined
            && (typeof data.settings !== 'object' || data.settings === null || Array.isArray(data.settings))) {
            return false;
        }
        if (data.inventory && typeof data.inventory === 'object') {
            for (const [keyName, value] of Object.entries(data.inventory as Record<string, unknown>)) {
                // Unknown sections are ignored for forward compatibility, but
                // every section mapped to an application key has an array
                // contract in the manifest format.
                if (STORAGE_KEYS[keyName as keyof typeof STORAGE_KEYS] && !Array.isArray(value)) return false;
            }
        }
        if (data[PURCHASE_RETURN_BACKUP_FIELD]) return restorePurchaseReturnBackup(data[PURCHASE_RETURN_BACKUP_FIELD]);
        // Build the full list of entries first and only touch localStorage
        // after we know the file actually contains restorable data — a
        // manifest with a bad shape must never wipe the current data.
        const entries: Array<[string, string]> = [];
        const collect = (keyName: string, value: unknown): boolean => {
            const storageKey = STORAGE_KEYS[keyName as keyof typeof STORAGE_KEYS];
            if (!storageKey || value === undefined || value === null) return false;
            entries.push([storageKey, typeof value === 'string' ? value : JSON.stringify(value)]);
            return true;
        };

        let imported = 0;

        // Critical data (stored flat with lowercase names) — must be arrays.
        for (const keyName of ['users', 'sales', 'returns']) {
            const value = data[keyName];
            if (value === undefined) continue;
            if (!Array.isArray(value)) continue;
            if (collect(keyName.toUpperCase(), value)) imported++;
        }
        if (data.invoice_counter !== undefined && collect('INVOICE_COUNTER', data.invoice_counter)) imported++;

        // Inventory (raw key names → versioned storage keys) — every section must be an array.
        const inventory = data.inventory;
        if (inventory && typeof inventory === 'object') {
            for (const [keyName, value] of Object.entries(inventory as Record<string, unknown>)) {
                if (!Array.isArray(value)) continue;
                if (collect(keyName, value)) imported++;
            }
        }

        // Settings
        const settings = data.settings;
        if (settings && typeof settings === 'object') {
            for (const [keyName, value] of Object.entries(settings as Record<string, unknown>)) {
                if (PRESERVED_KEYS.includes(keyName)) continue; // never overwrite local preferences/session
                if (collect(keyName, value)) imported++;
            }
        }

        // Any extra flat keys (includeAllData mode: non gx_ keys such as categories)
        for (const [key, value] of Object.entries(data)) {
            if (['manifest', 'users', 'sales', 'returns', 'invoice_counter', 'inventory', 'settings'].includes(key)) continue;
            if (key.startsWith('gx_') || key.startsWith('elahmed') || key === 'categories' || key === 'app_settings') {
                if (isRestorableKey(key) && value !== undefined && value !== null) {
                    entries.push([key, typeof value === 'string' ? value : JSON.stringify(value)]);
                    imported++;
                }
            }
        }

        if (imported === 0 || entries.length === 0) return false;

        // Partial backups only carry a subset of the data: overwrite what they
        // contain and keep everything else instead of wiping the shop.
        const isPartial = data.manifest !== null
            && typeof data.manifest === 'object'
            && (data.manifest as { partial?: unknown }).partial === true;
        if (!applyRestoreAtomically(entries, { preserveUnlisted: isPartial })) return false;

        console.info(`[importManifestBackup] restored ${imported} keys`);
        return true;
    } catch (err) {
        console.error('[importManifestBackup] failed:', err);
        return false;
    }
}

/**
 * Maps structured backup JSON (with mobiles[], computers[], sales[]...)
 * to the correct localStorage keys used by the app.
 */
interface LegacySaleItem {
    cost?: number;
    costPrice?: number;
    qty?: number;
    quantity?: number;
}

interface LegacySale {
    grossProfit?: number;
    total?: number;
    subtotal?: number;
    items?: LegacySaleItem[];
    [key: string]: unknown;
}

/** Legacy sections that a structured backup must contain (as arrays). */
const LEGACY_SECTION_KEYS = [
    'mobiles', 'mobileAccessories', 'mobileSpareParts', 'computers', 'computerAccessories', 'computerSpareParts',
    'devices', 'deviceAccessories', 'deviceSpareParts', 'usedDevices', 'cars', 'carOils', 'carSpareParts',
    'warehouseItems', 'batches', 'products', 'sales', 'returns', 'expenses', 'otherRevenue', 'damagedItems',
    'wallets', 'walletTransactions', 'purchaseInvoices', 'purchaseReturns', 'shiftClosings', 'stockMovements', 'auditLogs',
    'customers', 'customerDebts', 'suppliers', 'supplierTransactions', 'employees', 'partners', 'blacklist', 'reminders',
    'salaryRecords', 'advances', 'maintenances', 'installments', 'repairTickets', 'repairParts', 'users',
    'categories',
] as const;

function hasLegacySections(data: Record<string, unknown>): boolean {
    if (LEGACY_SECTION_KEYS.some(key => Array.isArray(data[key]) && (data[key] as unknown[]).length > 0)) {
        return true;
    }
    const inventory = data.inventory;
    if (inventory && typeof inventory === 'object' && !Array.isArray(inventory)) {
        return Object.values(inventory as Record<string, unknown>).some(Array.isArray);
    }
    return false;
}

export function importStructuredBackup(data: Record<string, unknown>): boolean {
    try {
        // Refuse files that carry none of the known legacy sections — otherwise
        // an unrelated JSON would clear every stored record.
        if (!hasLegacySections(data)) return false;

        // Build the complete restore plan first; nothing is deleted until every
        // value is known to serialize, and a mid-way failure rolls back.
        const entries: Array<[string, string]> = [];

        // Merge raw-key inventory blocks (e.g. { inventory: { MOBILES: [...] } })
        if (data.inventory && typeof data.inventory === 'object') {
            for (const [keyName, value] of Object.entries(data.inventory as Record<string, unknown>)) {
                const storageKey = STORAGE_KEYS[keyName as keyof typeof STORAGE_KEYS];
                if (storageKey && value !== undefined && value !== null) {
                    entries.push([storageKey, JSON.stringify(value)]);
                }
            }
        }

        // Helper to write an array to a storage key
        const write = (key: string, value: unknown) => {
            if (value !== undefined && value !== null) {
                entries.push([key, JSON.stringify(value)]);
            }
        };

        // ── Inventory ──────────────────────────────────────────────
        write(STORAGE_KEYS.MOBILES,             data.mobiles);
        write(STORAGE_KEYS.COMPUTERS,           data.computers);
        write(STORAGE_KEYS.DEVICES,             data.devices);
        write(STORAGE_KEYS.CARS,                data.cars);
        write(STORAGE_KEYS.CAR_OILS,            data.carOils);
        write(STORAGE_KEYS.CAR_SPARE_PARTS,     data.carSpareParts);
        write(STORAGE_KEYS.USED_DEVICES,        data.usedDevices);
        write(STORAGE_KEYS.MOBILE_ACCESSORIES,  data.mobileAccessories);
        write(STORAGE_KEYS.COMPUTER_ACCESSORIES, data.computerAccessories);
        write(STORAGE_KEYS.DEVICE_ACCESSORIES,  data.deviceAccessories);
        write(STORAGE_KEYS.MOBILE_SPARE_PARTS,  data.mobileSpareParts);
        write(STORAGE_KEYS.COMPUTER_SPARE_PARTS, data.computerSpareParts);
        write(STORAGE_KEYS.DEVICE_SPARE_PARTS,  data.deviceSpareParts);
        write(STORAGE_KEYS.WAREHOUSE,           data.warehouseItems);
        write(STORAGE_KEYS.BATCHES,             data.batches);
        write(STORAGE_KEYS.PRODUCTS,            data.products);

        // ── Sales & Finance ────────────────────────────────────────
        // Recalculate grossProfit for any sales where it's missing or zero
        let salesData = data.sales;
        if (Array.isArray(salesData)) {
            salesData = (salesData as LegacySale[]).map((sale) => {
                // Fix grossProfit if missing/zero but items exist with cost info
                if ((!sale.grossProfit || sale.grossProfit === 0) && Array.isArray(sale.items) && sale.items.length > 0) {
                    const totalCost = (sale.items ?? []).reduce((sum: number, item: LegacySaleItem) => {
                        const cost = item.cost || item.costPrice || 0;
                        const qty = item.qty || item.quantity || 1;
                        return sum + (cost * qty);
                    }, 0);
                    const total = sale.total || sale.subtotal || 0;
                    const grossProfit = total - totalCost;
                    return { ...sale, totalCost, grossProfit };
                }
                return sale;
            });
        }
        write(STORAGE_KEYS.SALES,               salesData);
        write(STORAGE_KEYS.RETURNS,             data.returns);
        write(STORAGE_KEYS.EXPENSES,            data.expenses);
        write(STORAGE_KEYS.OTHER_REVENUE,       data.otherRevenue);
        write(STORAGE_KEYS.DAMAGED,             data.damagedItems);
        write(STORAGE_KEYS.WALLETS,             data.wallets ?? []);
        write(STORAGE_KEYS.WALLET_TRANSACTIONS, data.walletTransactions);
        write(STORAGE_KEYS.PURCHASE_INVOICES,   data.purchaseInvoices);
        write(STORAGE_KEYS.PURCHASE_RETURNS,    data.purchaseReturns);
        write(STORAGE_KEYS.SHIFT_CLOSINGS,      data.shiftClosings);
        write(STORAGE_KEYS.STOCK_MOVEMENTS,     data.stockMovements);
        write(STORAGE_KEYS.AUDIT_LOGS,          data.auditLogs);

        // ── CRM ───────────────────────────────────────────────────
        write(STORAGE_KEYS.CUSTOMERS,           data.customers);
        write(STORAGE_KEYS.CUSTOMER_DEBTS,     data.customerDebts);
        write(STORAGE_KEYS.SUPPLIERS,           data.suppliers);
        write(STORAGE_KEYS.SUPPLIER_TRANSACTIONS, data.supplierTransactions);
        write(STORAGE_KEYS.EMPLOYEES,           data.employees);
        write(STORAGE_KEYS.PARTNERS,            data.partners);
        write(STORAGE_KEYS.BLACKLIST,           data.blacklist);
        write(STORAGE_KEYS.REMINDERS,           data.reminders);

        // ── Payroll ───────────────────────────────────────────────
        write(STORAGE_KEYS.SALARY_RECORDS,      data.salaryRecords);
        write(STORAGE_KEYS.ADVANCES,            data.advances);

        // ── Maintenance & Installments ────────────────────────────
        write(STORAGE_KEYS.MAINTENANCE,         data.maintenances);
        write(STORAGE_KEYS.INSTALLMENTS,        data.installments);
        write(STORAGE_KEYS.REPAIR_TICKETS,      data.repairTickets);
        write(STORAGE_KEYS.REPAIR_PARTS,        data.repairParts);

        // ── Users ─────────────────────────────────────────────────
        if (Array.isArray(data.users) && (data.users as unknown[]).length > 0) {
            write(STORAGE_KEYS.USERS, data.users);
        }

        // ── Settings ──────────────────────────────────────────────
        if (Array.isArray(data.settings)) {
            const settingsObj: Record<string, string> = {};
            (data.settings as { key: string; value: string }[]).forEach(s => {
                settingsObj[s.key] = s.value;
            });
            write('app_settings', settingsObj);
        }

        // ── Categories ────────────────────────────────────────────
        if (Array.isArray(data.categories) && (data.categories as unknown[]).length > 0) {
            write(STORAGE_KEYS.CATEGORIES, data.categories);
        }

        return applyRestoreAtomically(entries);
    } catch (err) {
        console.error('[importStructuredBackup] failed:', err);
        return false;
    }
}

// ─── Manual File Download ────────────────────────────────────

export function downloadManualBackup(): void {
    const json = generateBackupData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GX_Retail_Backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

// ─── IndexedDB for Directory Handle (Auto Backup) ────────────

const DB_NAME = 'gx_backup_db';
const STORE_NAME = 'handles';

function getDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

export async function saveDirHandle(handle: FileSystemDirectoryHandle): Promise<void> {
    const db = await getDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(handle, 'backupDir');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

export async function getDirHandle(): Promise<FileSystemDirectoryHandle | null> {
    const db = await getDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get('backupDir');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(tx.error || req.error);
    });
}

export async function clearDirHandle(): Promise<void> {
    const db = await getDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete('backupDir');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

// ─── Auto Backup Execution ───────────────────────────────────

let _permissionToastShown = false;

export async function executeAutoBackupIfDue(): Promise<boolean> {
    const settings = getBackupSettings();
    if (!settings.autoBackupEnabled) return false;

    // Check interval
    if (settings.lastBackupDate) {
        const last = new Date(settings.lastBackupDate).getTime();
        const now = Date.now();
        const hoursPassed = (now - last) / (1000 * 60 * 60);
        if (hoursPassed < settings.intervalHours) return false; // not due yet
    }

    try {
        const dirHandle = await getDirHandle();
        if (!dirHandle) return false;

        // Verify permission to write (File System Access API permissions are not in lib.dom yet)
        const permOptions: FileSystemPermissionOptions = { mode: 'readwrite' };
        const permHandle = dirHandle as FileSystemDirectoryHandle & PermissionCapableDirectoryHandle;
        if ((await permHandle.queryPermission(permOptions)) !== 'granted') {
            if (_permissionToastShown) return false;
            
            _permissionToastShown = true;
            toast.error('أذونات النسخ الاحتياطي التلقائي', {
                description: 'يرجى إعطاء الصلاحية حتى يتمكن النظام من حفظ النسخة الاحتياطية تلقائياً.',
                action: {
                    label: 'منح الصلاحية',
                    onClick: async () => {
                        try {
                            const requestStatus = await permHandle.requestPermission(permOptions);
                            if (requestStatus === 'granted') {
                                toast.success('تم منح الصلاحية بنجاح! سيتم استئناف النسخ الاحتياطي.');
                                executeAutoBackupIfDue();
                            }
                        } catch (e) {
                            console.error('Failed to grant permission manually', e);
                        }
                    }
                },
                duration: 15000,
            });
            return false;
        }

        const fileName = `GX_AutoBackup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        const json = generateBackupData();
        await writable.write(json);
        await writable.close();

        // Update last backup date
        saveBackupSettings({ ...settings, lastBackupDate: new Date().toISOString() });
        return true;
    } catch (err) {
        console.error('Auto backup failed:', err);
        return false;
    }
}
