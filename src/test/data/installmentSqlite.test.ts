import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replaceInstallmentContracts, readInstallmentContracts } from '../../../electron/installmentsDb';
import { buildContractFromDraft } from '@/domain/installments';
import { transactionReferenceField } from '@/domain/installmentTransaction';

describe('REM-234 real SQLite persistence', () => {
  it('keeps no-phone identity and payments after close/open and rolls back duplicate references', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rem234-sqlite-'));
    const path = join(dir, 'test.sqlite');
    let db = new Database(path);
    try {
      const source = readFileSync('electron/db.ts', 'utf8');
      const schema = source.slice(source.indexOf('export function initializeDatabase')).match(/db\.exec\(`([\s\S]*?)`\);/)?.[1];
      if (!schema) throw new Error('Cannot find existing application schema');
      db.exec(schema);
      const contract = buildContractFromDraft({ customerName: 'عميل اختبار', customerPhone: '', customerAddress: '', customerIdCard: '', guarantorName: '', guarantorIdCard: '', productName: 'تحويل اختبار', contractType: 'transfer', cashPrice: 10000, installmentPrice: 12000, downPayment: 2000, months: 2, customFields: [transactionReferenceField('SQL-234')] }, { id: 'i234', contractNumber: 'INS-0001', createdAt: '2026-12-02', updatedAt: '2026-12-02' });
      const saved = replaceInstallmentContracts(db, [contract as unknown as Record<string, unknown>]);
      const customerId = saved[0].customerId;
      const edited = { ...saved[0], customerName: 'اسم معدل', payments: [{ id: 'p234', amount: 1000, date: '2026-12-02', allocations: [] }] };
      replaceInstallmentContracts(db, [edited]);
      db.close(); db = new Database(path);
      const reopened = readInstallmentContracts(db);
      expect(reopened[0].customerId).toBe(customerId);
      expect(reopened[0].payments).toHaveLength(1);
      expect(db.prepare('SELECT COUNT(*) AS n FROM customers').get()).toEqual({ n: 1 });
      expect(db.prepare('SELECT COUNT(*) AS n FROM sales').get()).toEqual({ n: 0 });
      expect(() => replaceInstallmentContracts(db, [...reopened, { ...reopened[0], id: 'duplicate', contractNumber: 'INS-0002' }])).toThrow(/المعاملة/);
      expect(readInstallmentContracts(db)).toEqual(reopened);
    } finally { db.close(); rmSync(dir, { recursive: true, force: true }); }
  }, 30_000);
});
