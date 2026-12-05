// ============================================================
// BACKUP & RESTORE SYSTEM
// Manual export/import with validation
// V1: Production-ready backup solution
// ============================================================

import { STORAGE_KEYS } from '@/config';
import { PURCHASE_RETURN_BACKUP_FIELD, readPurchaseReturnBackup, restorePurchaseReturnBackup } from './purchaseReturnBackupBridge';
import { PURCHASE_RETURN_JOURNAL, purchaseReturnStorageRaw, purchaseReturnStorageKeys } from './purchaseReturnStorage';

// ─── Types ────────────────────────────────────────────────────────────

export interface BackupManifest {
  version: string;           // "1.0.0"
  createdAt: string;          // ISO timestamp
  machineId: string;       // For compatibility
  appVersion: string;       // ELAHMED retail suite version
  checksum: string;         // SHA-256 of compressed data
  partial?: boolean;        // True if backup is incomplete
  note?: string;           // User note
}

export interface BackupData {
  manifest: BackupManifest;
  // Key-value storage data
  users?: unknown[];
  sales?: unknown[];
  inventory?: Record<string, unknown[]>;
  settings?: Record<string, unknown>;
  financials?: Record<string, unknown[]>;
  [key: string]: unknown;
}

export interface RestoreResult {
  success: boolean;
  imported: number;
  skipped: number;
  errors: string[];
  warnings: string[];
}

// ─── Constants ────────────────────────────────────────────────────────

const BACKUP_VERSION = '1.0.0';
const CURRENT_APP_VERSION = '3.1.1';

// Critical keys that MUST be backed up (for restore)
const CRITICAL_KEYS: (keyof typeof STORAGE_KEYS)[] = [
  'USERS',
  'SALES',
  'RETURNS',
  'INVOICE_COUNTER',
];

// Important keys (recommended)
const IMPORTANT_KEYS: (keyof typeof STORAGE_KEYS)[] = [
  'MOBILES', 'COMPUTERS', 'DEVICES', 'CARS',
  'WALLETS', 'CUSTOMERS', 'CUSTOMER_DEBTS', 'SUPPLIERS',
  'EXPENSES', 'INSTALLMENTS',
  'MAINTENANCE', 'REPAIRS',
  'PURCHASE_INVOICES', 'PURCHASE_RETURNS', 'BATCHES', 'SUPPLIER_TRANSACTIONS', 'WALLET_TRANSACTIONS',
  'PRODUCTS', 'MOBILE_ACCESSORIES', 'COMPUTER_ACCESSORIES', 'DEVICE_ACCESSORIES',
  'MOBILE_SPARE_PARTS', 'COMPUTER_SPARE_PARTS', 'DEVICE_SPARE_PARTS', 'CAR_OILS', 'CAR_SPARE_PARTS',
];

// Settings/lookup data
const SETTINGS_KEYS: (keyof typeof STORAGE_KEYS)[] = [
  'APP_SETTINGS', 'INVOICE_SETTINGS',
  'BACKUP_SETTINGS', 'THEME', 'LANGUAGE',
];

// ─── Compression (Simple RLE-like) ─────────────────────────────────

// ─── Checksum Generation ─────────────────────────────────────────

async function generateChecksum(data: string): Promise<string> {
  const encoder = new TextEncoder();
  const dataBuffer = encoder.encode(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// ─── Core Functions ────────────────────��──────────────────────────────

/**
 * Create a full backup of all application data.
 */
export async function createBackup(options?: {
  includeAllData?: boolean;
  note?: string;
  partial?: boolean;
}): Promise<BackupData> {
  const startTime = Date.now();
  
  const manifest: BackupManifest = {
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    machineId: localStorage.getItem(STORAGE_KEYS.MACHINE_ID) || 'unknown',
    appVersion: CURRENT_APP_VERSION,
    checksum: '', // Will be computed after data
    partial: options?.partial ?? false,
    note: options?.note,
  };

  const data: BackupData = { manifest };

  // Get critical data (users, sales, counters)
  for (const keyName of CRITICAL_KEYS) {
    const key = STORAGE_KEYS[keyName];
    if (key) {
      const raw = purchaseReturnStorageRaw(key);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          data[keyName.toLowerCase()] = parsed;
        } catch {
          // Skip corrupted data
        }
      }
    }
  }

  // Get inventory data
  const inventory: Record<string, unknown[]> = {};
  for (const keyName of IMPORTANT_KEYS) {
    const key = STORAGE_KEYS[keyName];
    if (key) {
      const raw = purchaseReturnStorageRaw(key);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          inventory[keyName] = parsed;
        } catch {
          // Skip
        }
      }
    }
  }
  data.inventory = inventory;

  // Get settings
  const settings: Record<string, unknown> = {};
  for (const keyName of SETTINGS_KEYS) {
    const key = STORAGE_KEYS[keyName];
    if (key) {
      const raw = purchaseReturnStorageRaw(key);
      if (raw) {
        try {
          settings[keyName] = JSON.parse(raw);
        } catch {
          // Skip
        }
      }
    }
  }
  data.settings = settings;

  // Include ALL data by default. A "full" backup that silently omitted
  // customers/installments/partners used to make the restore wipe those
  // sections, so only explicitly partial backups stay narrow.
  const includeAll = options?.includeAllData ?? !options?.partial;
  if (includeAll) {
    const alreadyIncluded = new Set<string>([
      ...CRITICAL_KEYS.map(k => STORAGE_KEYS[k] as string),
      ...IMPORTANT_KEYS.map(k => STORAGE_KEYS[k] as string),
      ...SETTINGS_KEYS.map(k => STORAGE_KEYS[k] as string),
    ]);
    // Never export the active login session
    const neverExport = new Set<string>([
      STORAGE_KEYS.AUTH_USER as string,
      STORAGE_KEYS.AUTH_TOKEN as string,
      'gx_session_version',
      'gx_session_ts',
      'gx_recovery_code_v1',
      'gx_default_owner_password',
    ]);
    for (const key of purchaseReturnStorageKeys()) {
      if (key && key !== PURCHASE_RETURN_JOURNAL && !alreadyIncluded.has(key) && !neverExport.has(key)) {
        const raw = purchaseReturnStorageRaw(key);
        if (raw) {
          try {
            data[key] = JSON.parse(raw);
          } catch {
            data[key] = raw;
          }
        }
      }
    }
  }

  const purchaseReturnData = readPurchaseReturnBackup();
  if (purchaseReturnData) data[PURCHASE_RETURN_BACKUP_FIELD] = purchaseReturnData;
  // Compute checksum
  const jsonString = JSON.stringify(data);
  manifest.checksum = await generateChecksum(jsonString);

  const duration = Date.now() - startTime;
  console.log(`[Backup] Created in ${duration}ms, checksum: ${manifest.checksum.substring(0, 16)}...`);

  return data;
}

/**
 * Recompute the checksum exactly the way createBackup did: over the whole
 * document with the checksum field blanked out.
 */
export async function computeBackupChecksum(backup: BackupData): Promise<string> {
  const clone: BackupData = { ...backup, manifest: { ...backup.manifest, checksum: '' } };
  return generateChecksum(JSON.stringify(clone));
}

/**
 * Verify that a backup file was not truncated or edited after creation.
 * Restoring a damaged file is worse than refusing it, so a mismatch is fatal.
 */
export async function verifyBackupChecksum(backup: BackupData): Promise<{ ok: boolean; reason?: string }> {
  const stored = backup?.manifest?.checksum;
  if (!stored) {
    return { ok: false, reason: 'الملف لا يحتوي على بصمة تحقق (checksum) — قد يكون قديماً أو معدّلاً' };
  }
  try {
    const expected = await computeBackupChecksum(backup);
    if (expected !== stored) {
      return { ok: false, reason: 'بصمة الملف لا تطابق محتواه — الملف تالف أو تم تعديله بعد إنشائه' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: `تعذر التحقق من سلامة الملف: ${err instanceof Error ? err.message : 'خطأ غير معروف'}` };
  }
}

/**
 * Export backup to file (download).
 */
export function exportToFile(backup: BackupData, filename?: string): void {
  const jsonString = JSON.stringify(backup, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  
  const finalFilename = filename || 
    `elahmed-backup-${backup.manifest.createdAt.split('T')[0]}.json`;
  
  const a = document.createElement('a');
  a.href = url;
  a.download = finalFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  console.log(`[Backup] Exported: ${finalFilename}`);
}

/**
 * Import backup from file.
 */
export async function importFromFile(file: File): Promise<BackupData> {
  const text = await file.text();
  const backup = JSON.parse(text) as BackupData;
  
  // Validate structure
  if (!backup.manifest) {
    throw new Error('ملف النسخ الاحتياطي غير صالح -头部_missing');
  }
  
  return backup;
}

/**
 * Validate backup before restore.
 */
export function validateBackup(backup: BackupData): { valid: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check manifest
  if (!backup.manifest?.version) {
    errors.push('ملف النسخ الاحتياطي تالف -头部_مفقود');
  }

  // Check version compatibility
  if (backup.manifest?.appVersion) {
    const [backupMajor] = backup.manifest.appVersion.split('.');
    const [currentMajor] = CURRENT_APP_VERSION.split('.');
    
    if (backupMajor !== currentMajor) {
      warnings.push(`نسخة_النسخ الاحتياطي (v${backup.manifest.appVersion}) قد لا تكون متوافقة مع الإصدار الحالي (v${CURRENT_APP_VERSION})`);
    }
  }

  // Check critical data exists
  const criticalCount = CRITICAL_KEYS.filter(k => 
    backup[k.toLowerCase() as keyof BackupData]
  ).length;
  
  if (criticalCount === 0) {
    warnings.push('لا توجد بيانات_حرجة في ملف النسخ الاحتياطي');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Restore backup to localStorage.
 */
export async function restoreBackup(
  backup: BackupData,
  options?: {
    dryRun?: boolean;
    skipExisting?: boolean;
  }
): Promise<RestoreResult> {
  const result: RestoreResult = {
    success: false,
    imported: 0,
    skipped: 0,
    errors: [],
    warnings: [],
  };

  // Validate first
  const validation = validateBackup(backup);
  if (!validation.valid) {
    result.errors.push(...validation.errors);
    return result;
  }
  
  result.warnings.push(...validation.warnings);

  // Dry run - just report what would happen
  if (options?.dryRun) {
    result.warnings.push('جافة التشغيل - لن يتم استيراد أي بيانات');
    result.success = true;
    return result;
  }

  if (backup[PURCHASE_RETURN_BACKUP_FIELD]) {
    try {
      if (options?.skipExisting) throw new Error('لا يمكن تجزئة استعادة بيانات مرتجع الشراء');
      restorePurchaseReturnBackup(backup[PURCHASE_RETURN_BACKUP_FIELD]);
      result.success = true; result.imported = 10;
      result.warnings.push('استعيدت حزمة مرتجع الشراء وتوابعها الفعلية من SQLite (10 جداول)؛ لا تمثل هذه العملية استعادة بقية أقسام النظام.');
    } catch (error) { result.errors.push(error instanceof Error ? error.message : String(error)); }
    return result;
  }
  // Restore critical data
  const criticalRestore = async (keyName: string, data: unknown) => {
    const storageKey = STORAGE_KEYS[keyName as keyof typeof STORAGE_KEYS];
    if (!storageKey) return false;
    
    const existing = localStorage.getItem(storageKey);
    
    if (existing && options?.skipExisting) {
      result.skipped++;
      return false;
    }
    
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
      result.imported++;
      return true;
    } catch (e) {
      result.errors.push(`فشل استيراد ${keyName}: ${e instanceof Error ? e.message : 'unknown'}`);
      return false;
    }
  };

  // Restore users
  if (backup.users) {
    await criticalRestore('USERS', backup.users);
  }

  // Restore sales
  if (backup.sales) {
    await criticalRestore('SALES', backup.sales);
  }

  // Restore returns
  if (backup.returns) {
    await criticalRestore('RETURNS', backup.returns);
  }

  // Restore invoice counter
  if (backup.invoice_counter) {
    localStorage.setItem(STORAGE_KEYS.INVOICE_COUNTER, String(backup.invoice_counter));
    result.imported++;
  }

  // Restore inventory (if not skipped)
  if (backup.inventory) {
    for (const [keyName, data] of Object.entries(backup.inventory)) {
      await criticalRestore(keyName, data);
    }
  }

  // Restore settings (if not skipped)
  if (backup.settings) {
    for (const [keyName, data] of Object.entries(backup.settings)) {
      await criticalRestore(keyName, data);
    }
  }

  result.success = result.errors.length === 0;
  
  console.log(`[Restore] Imported: ${result.imported}, Skipped: ${result.skipped}, Errors: ${result.errors.length}`);
  
  return result;
}

/**
 * Quick backup - critical data only.
 */
export async function quickBackup(): Promise<void> {
  const backup = await createBackup({ partial: true });
  exportToFile(backup);
}

/**
 * Full backup - all data.
 */
export async function fullBackup(): Promise<void> {
  const backup = await createBackup({ includeAllData: true });
  exportToFile(backup);
}
