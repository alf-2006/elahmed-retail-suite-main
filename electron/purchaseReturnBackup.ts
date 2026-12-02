import type Database from 'better-sqlite3';
import { reconcilePurchaseReturnDues } from './purchaseReturnDb';
// Includes the real accounting/stock rows, not renderer localStorage shadows.
export const PURCHASE_RETURN_BACKUP_TABLES = ['products', 'accessories', 'suppliers', 'wallets', 'purchase_invoices', 'purchase_invoice_items', 'product_batches', 'supplier_transactions', 'safe_transactions', 'purchase_returns'] as const;
export interface PurchaseReturnBackup {
  version: 1;
  tables: Record<string, Record<string, unknown>[]>;
}
export function exportPurchaseReturnBackup(db: Database.Database): PurchaseReturnBackup {
  return db.transaction(() => ({ version: 1 as const, tables: Object.fromEntries(PURCHASE_RETURN_BACKUP_TABLES.map(table => [table, db.prepare(`SELECT * FROM ${table}`).all()])) as PurchaseReturnBackup['tables'] }))();
}
export function importPurchaseReturnBackup(db: Database.Database, payload: unknown): boolean {
  const backup = payload as PurchaseReturnBackup;
  if (backup?.version !== 1 || !backup.tables || !PURCHASE_RETURN_BACKUP_TABLES.every(table => Array.isArray(backup.tables[table]))) throw new Error('نسخة مرتجع الشراء ناقصة؛ يجب تضمين المخزون والخزنة والدفتر وروابط المصدر');
  // SQLite ignores changing foreign_keys inside an active transaction. Disable
  // before BEGIN and restore in finally; foreign_key_check gates the commit.
  const foreignKeys = db.pragma('foreign_keys', { simple: true });
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      for (const table of [...PURCHASE_RETURN_BACKUP_TABLES].reverse()) db.prepare(`DELETE FROM ${table}`).run();
      for (const table of PURCHASE_RETURN_BACKUP_TABLES) {
        const columns = (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map(row => row.name);
        for (const row of backup.tables[table]) {
          if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('صف نسخة غير صالح');
          const keys = Object.keys(row);
          if (!keys.length || keys.some(key => !columns.includes(key))) throw new Error('أعمدة نسخة غير صالحة');
          db.prepare(`INSERT INTO ${table} (${keys.map(key => `"${key}"`).join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map(key => row[key]));
        }
      }
      reconcilePurchaseReturnDues(db);
      if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('روابط النسخة غير متسقة؛ لم تُستعد البيانات');
    }).immediate();
    return true;
  } finally { db.pragma(`foreign_keys = ${foreignKeys ? 'ON' : 'OFF'}`); }
}
